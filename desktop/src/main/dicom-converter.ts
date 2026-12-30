import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';

export interface DicomConvertedResult {
  cacheKey: string;
  kind: 'image' | 'video';
  ext: string;
  mimeType: string;
  isDicomCine: boolean;
  outputRelPath: string;
  posterRelPath?: string;
  frameRelPaths?: string[];
  fps: number;
  frameCount: number;
  width: number;
  height: number;
  patientName?: string;
  studyDate?: string;
  modality?: string;
  transferSyntax?: string;
}

const DICOM_EXTS = new Set(['.dcm', '.dsm', '.dicom', '.ima']);
const SKIP_NON_DICOM_NAMES = new Set([
  'dicomdir',
  'thumbs.db',
  'desktop.ini',
  'autorun.inf',
]);
const SKIP_NON_DICOM_EXTS = new Set([
  '.txt', '.xml', '.json', '.html', '.htm', '.css', '.js', '.ts', '.map',
  '.log', '.ini', '.cfg', '.conf', '.inf', '.bat', '.cmd', '.ps1', '.sh',
  '.exe', '.dll', '.sys', '.msi', '.com', '.scr',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.csv', '.rtf',
  '.zip', '.rar', '.7z', '.tar', '.gz',
  '.db', '.sqlite', '.sqlite3', '.wal', '.shm', '.mdb',
  '.tmp', '.part', '.crdownload', '.bak', '.lnk',
  '.jpg', '.jpeg', '.png', '.bmp', '.webp', '.gif', '.svg', '.ico',
  '.mp4', '.m4v', '.webm', '.mov', '.avi', '.mkv', '.wmv', '.mp3', '.wav',
]);
const KNOWN_EXPLICIT_VRS = new Set([
  'AE', 'AS', 'AT', 'CS', 'DA', 'DS', 'DT', 'FL', 'FD', 'IS', 'LO', 'LT',
  'OB', 'OD', 'OF', 'OL', 'OV', 'OW', 'PN', 'SH', 'SL', 'SQ', 'SS', 'ST',
  'SV', 'TM', 'UC', 'UI', 'UL', 'UN', 'UR', 'US', 'UT', 'UV',
]);
const LONG_VRS = new Set([
  'OB', 'OD', 'OF', 'OL', 'OV', 'OW', 'SQ', 'SV', 'UC', 'UN', 'UR', 'UT', 'UV',
]);

// ─── CRC32 + Pure-JS PNG Encoder (Zero external dependencies) ─────────────────
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaToPng(width: number, height: number, rgba: Uint8Array): Buffer {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // Filter type 0 (None)
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), rowStart + 1);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // Bit depth
  ihdr[9] = 6; // Color type: RGBA
  ihdr[10] = 0; // Compression
  ihdr[11] = 0; // Filter
  ihdr[12] = 0; // Interlace

  const idatData = zlib.deflateSync(raw, { level: 3 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idatData),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ─── Fast DICOM File Detection ────────────────────────────────────────────────
function isZlibHeader(b0: number, b1: number): boolean {
  return b0 === 0x78 && (b1 === 0x01 || b1 === 0x5e || b1 === 0x9c || b1 === 0xda);
}

function looksLikePreamblelessDicom(header: Buffer, bytesRead: number): boolean {
  if (bytesRead < 16) return false;
  const group = header.readUInt16LE(0);
  const elem = header.readUInt16LE(2);
  // Standard preamble-less DICOM almost always begins with Group 0008 (or 0002) metadata tags
  if (group !== 0x0008 && group !== 0x0002) return false;
  if (elem > 0x2000) return false;

  const vr = header.toString('ascii', 4, 6);
  if (KNOWN_EXPLICIT_VRS.has(vr)) {
    if (LONG_VRS.has(vr)) {
      const vLen = header.readUInt32LE(8);
      return vLen <= 65536;
    }
    const vLen = header.readUInt16LE(6);
    return vLen <= 4096;
  }

  // Implicit VR Little Endian: 4-byte length at offset 4
  const implLen = header.readUInt32LE(4);
  return implLen > 0 && implLen <= 512;
}

/**
 * Fast detection of DICOM files:
 * 1. Explicit DICOM extensions (.dcm, .dsm, .dicom, .ima)
 * 2. ANY extensionless file of ANY name/length (e.g. "DICOM", "0001", "IMG01", Orthanc UUIDs)
 *    OR numeric/OID dotted filenames (e.g. "1.2.840.113619.2.55.3.12345") verified via:
 *    - Part-10 "DICM" magic bytes at offset 128
 *    - Zlib-compressed Orthanc DICOM ("DICM" after inflate)
 *    - Legacy preamble-less DICOM starting directly with Group 0008
 */
export function isDicomFileQuick(filePath: string): boolean {
  const baseLower = path.basename(filePath).toLowerCase();
  if (SKIP_NON_DICOM_NAMES.has(baseLower) || baseLower.startsWith('index')) {
    return false;
  }

  const ext = path.extname(filePath).toLowerCase();
  if (DICOM_EXTS.has(ext)) {
    return true;
  }
  // Skip known non-DICOM extensions immediately, but allow extensionless AND numeric/OID dotted names
  if (ext && SKIP_NON_DICOM_EXTS.has(ext)) {
    return false;
  }

  let fd: number | null = null;
  try {
    fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(132);
    const bytesRead = fs.readSync(fd, header, 0, 132, 0);
    if (bytesRead >= 132 && header.toString('ascii', 128, 132) === 'DICM') {
      return true;
    }
    // Check Orthanc zlib-compressed DICOM file (StorageCompression: true)
    if (bytesRead >= 2 && isZlibHeader(header[0], header[1])) {
      // Read up to 4KB to inflate the first block and verify "DICM" magic
      const probe = Buffer.alloc(4096);
      const probeRead = fs.readSync(fd, probe, 0, probe.length, 0);
      try {
        const inflated = zlib.inflateSync(probe.subarray(0, probeRead), {
          finishFlush: zlib.constants.Z_SYNC_FLUSH,
        });
        if (inflated.length >= 132 && inflated.toString('ascii', 128, 132) === 'DICM') {
          return true;
        }
      } catch {
        // Fallback: if partial stream threw Z_BUF_ERROR, inflate full file only if reasonable size
        const stat = fs.fstatSync(fd);
        if (stat.size > 200 && stat.size < 120 * 1024 * 1024) {
          try {
            const fullBuf = fs.readFileSync(filePath);
            const inflated = zlib.inflateSync(fullBuf);
            if (inflated.length >= 132 && inflated.toString('ascii', 128, 132) === 'DICM') {
              return true;
            }
          } catch {}
        }
      }
    }
    // Legacy preamble-less DICOM fallback (must be at least 512 bytes)
    if (bytesRead >= 16) {
      const stat = fs.fstatSync(fd);
      if (stat.size >= 512 && looksLikePreamblelessDicom(header, bytesRead)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {}
    }
  }
}

// ─── Binary Readers & Helpers ─────────────────────────────────────────────────
function readU16(buf: Buffer, offset: number, bigEndian: boolean): number {
  return bigEndian ? buf.readUInt16BE(offset) : buf.readUInt16LE(offset);
}

function readU32(buf: Buffer, offset: number, bigEndian: boolean): number {
  return bigEndian ? buf.readUInt32BE(offset) : buf.readUInt32LE(offset);
}

function readStr(buf: Buffer, start: number, len: number): string {
  return buf
    .toString('latin1', start, start + len)
    .replace(/\0+$/g, '')
    .trim();
}

function parseFirstNumber(str: string | undefined): number | undefined {
  if (!str) return undefined;
  const first = str.split('\\')[0]?.trim();
  if (!first) return undefined;
  const n = Number(first);
  return Number.isFinite(n) ? n : undefined;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function skipUndefinedSequence(buf: Buffer, start: number, bigEndian: boolean): number {
  let pos = start;
  let depth = 1;
  while (pos + 8 <= buf.length && depth > 0) {
    const g = readU16(buf, pos, bigEndian);
    const e = readU16(buf, pos + 2, bigEndian);
    const len = readU32(buf, pos + 4, bigEndian);
    if (g === 0xfffe && e === 0xe0dd) {
      pos += 8;
      depth -= 1;
      continue;
    }
    if (g === 0xfffe && e === 0xe000) {
      pos += 8;
      if (len === 0xffffffff) {
        depth += 1;
      } else {
        pos += len;
      }
      continue;
    }
    if (g === 0xfffe && e === 0xe00d) {
      pos += 8;
      depth -= 1;
      continue;
    }
    // Inside undefined-length item: skip element carefully
    const vr = buf.toString('ascii', pos + 4, pos + 6);
    const isAsciiVr = vr.charCodeAt(0) >= 65 && vr.charCodeAt(0) <= 90 && vr.charCodeAt(1) >= 65 && vr.charCodeAt(1) <= 90;
    if (isAsciiVr) {
      if (LONG_VRS.has(vr)) {
        if (pos + 12 > buf.length) return buf.length;
        const vLen = readU32(buf, pos + 8, bigEndian);
        pos += 12;
        if (vLen === 0xffffffff) {
          depth += 1;
        } else {
          pos += vLen;
        }
      } else {
        const vLen = readU16(buf, pos + 6, bigEndian);
        pos += 8 + vLen;
      }
    } else {
      if (len === 0xffffffff) {
        pos += 8;
        depth += 1;
      } else {
        pos += 8 + len;
      }
    }
  }
  return Math.min(pos, buf.length);
}

// ─── Encapsulated PixelData Fragment Extractor ────────────────────────────────
function extractEncapsulatedFragments(
  buf: Buffer,
  start: number,
  bigEndian: boolean
): { botOffsets: number[]; fragments: Buffer[] } {
  let pos = start;
  const botOffsets: number[] = [];
  const fragments: Buffer[] = [];
  let isFirstItem = true;

  while (pos + 8 <= buf.length) {
    const g = readU16(buf, pos, bigEndian);
    const e = readU16(buf, pos + 2, bigEndian);
    const len = readU32(buf, pos + 4, bigEndian);
    pos += 8;

    if (g === 0xfffe && e === 0xe0dd) {
      break;
    }
    if (g !== 0xfffe || e !== 0xe000) {
      break;
    }
    const end = Math.min(pos + len, buf.length);
    const itemData = buf.subarray(pos, end);
    pos = end;

    if (isFirstItem) {
      isFirstItem = false;
      for (let i = 0; i + 4 <= itemData.length; i += 4) {
        botOffsets.push(readU32(itemData, i, bigEndian));
      }
    } else if (itemData.length > 0) {
      fragments.push(itemData);
    }
  }

  return { botOffsets, fragments };
}

/**
 * Extracts individual JPEG frames from DICOM encapsulated fragments.
 * Handles both 1-fragment-per-frame AND multi-fragment JPEG frames cleanly.
 */
function extractJpegFrames(fragments: Buffer[], expectedFrames: number): Buffer[] {
  if (fragments.length === 0) return [];

  // Fast path: every fragment starts with JPEG SOI (FF D8) and count matches
  const allStartWithSoi = fragments.every(
    (f) => f.length >= 4 && f[0] === 0xff && f[1] === 0xd8
  );
  if (allStartWithSoi && (fragments.length === expectedFrames || expectedFrames <= 1)) {
    return fragments;
  }

  // Group consecutive fragments starting on each JPEG SOI (FF D8 FF)
  const grouped: Buffer[] = [];
  let currentParts: Buffer[] = [];

  for (const frag of fragments) {
    const isNewFrame =
      frag.length >= 3 && frag[0] === 0xff && frag[1] === 0xd8 && frag[2] === 0xff;
    if (isNewFrame && currentParts.length > 0) {
      grouped.push(Buffer.concat(currentParts));
      currentParts = [frag];
    } else {
      currentParts.push(frag);
    }
  }
  if (currentParts.length > 0) {
    grouped.push(Buffer.concat(currentParts));
  }

  if (grouped.length > 0 && grouped[0].length >= 2 && grouped[0][0] === 0xff && grouped[0][1] === 0xd8) {
    return grouped;
  }

  // Fallback: scan concatenated stream for FF D8 ... FF D9 pairs
  const all = Buffer.concat(fragments);
  const frames: Buffer[] = [];
  let searchPos = 0;
  while (searchPos < all.length - 4) {
    const soi = all.indexOf(Buffer.from([0xff, 0xd8, 0xff]), searchPos);
    if (soi < 0) break;
    const nextSoi = all.indexOf(Buffer.from([0xff, 0xd8, 0xff]), soi + 3);
    const searchEnd = nextSoi >= 0 ? nextSoi : all.length;
    const eoi = all.lastIndexOf(Buffer.from([0xff, 0xd9]), searchEnd - 2);
    if (eoi > soi) {
      frames.push(all.subarray(soi, eoi + 2));
      searchPos = eoi + 2;
    } else if (nextSoi > soi) {
      frames.push(all.subarray(soi, nextSoi));
      searchPos = nextSoi;
    } else {
      frames.push(all.subarray(soi));
      break;
    }
  }
  return frames;
}

// ─── RLE Lossless Decoder (Transfer Syntax 1.2.840.10008.1.2.5) ───────────────
function decodeRleSegment(src: Buffer, start: number, end: number, expectedLen: number): Uint8Array {
  const out = new Uint8Array(expectedLen);
  let inPos = start;
  let outPos = 0;
  while (inPos < end && outPos < expectedLen) {
    const n = src.readInt8(inPos++);
    if (n >= 0 && n <= 127) {
      const count = n + 1;
      for (let i = 0; i < count && inPos < end && outPos < expectedLen; i++) {
        out[outPos++] = src[inPos++];
      }
    } else if (n >= -127 && n <= -1) {
      const count = 1 - n;
      if (inPos >= end) break;
      const val = src[inPos++];
      for (let i = 0; i < count && outPos < expectedLen; i++) {
        out[outPos++] = val;
      }
    }
    // n === -128 is a no-op
  }
  return out;
}

function decodeRleFrameToRgba(
  frameBuf: Buffer,
  width: number,
  height: number,
  samplesPerPixel: number,
  photometric: string,
  bitsAllocated: number
): Uint8Array | null {
  if (frameBuf.length < 64) return null;
  const numSegments = frameBuf.readUInt32LE(0);
  if (numSegments < 1 || numSegments > 15) return null;
  const offsets: number[] = [];
  for (let i = 0; i < numSegments; i++) {
    offsets.push(frameBuf.readUInt32LE(4 + i * 4));
  }

  const pixelCount = width * height;
  const segments: Uint8Array[] = [];
  for (let i = 0; i < numSegments; i++) {
    const segStart = offsets[i];
    const segEnd = i + 1 < numSegments ? offsets[i + 1] : frameBuf.length;
    segments.push(decodeRleSegment(frameBuf, segStart, segEnd, pixelCount));
  }

  const rgba = new Uint8Array(pixelCount * 4);
  if (samplesPerPixel === 3 && segments.length >= 3) {
    const isYbr = photometric.startsWith('YBR');
    const c0 = segments[0];
    const c1 = segments[1];
    const c2 = segments[2];
    for (let i = 0; i < pixelCount; i++) {
      const idx = i * 4;
      if (isYbr) {
        const y = c0[i];
        const cb = c1[i] - 128;
        const cr = c2[i] - 128;
        rgba[idx] = clampByte(y + 1.402 * cr);
        rgba[idx + 1] = clampByte(y - 0.344136 * cb - 0.714136 * cr);
        rgba[idx + 2] = clampByte(y + 1.772 * cb);
      } else {
        rgba[idx] = c0[i];
        rgba[idx + 1] = c1[i];
        rgba[idx + 2] = c2[i];
      }
      rgba[idx + 3] = 255;
    }
    return rgba;
  }

  // Grayscale (8-bit or 16-bit)
  const invert = photometric === 'MONOCHROME1';
  if (bitsAllocated === 16 && segments.length >= 2) {
    const hi = segments[0];
    const lo = segments[1];
    let minV = 65535;
    let maxV = 0;
    const vals = new Uint16Array(pixelCount);
    for (let i = 0; i < pixelCount; i++) {
      const v = (hi[i] << 8) | lo[i];
      vals[i] = v;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const span = Math.max(1, maxV - minV);
    for (let i = 0; i < pixelCount; i++) {
      let g = Math.round(((vals[i] - minV) / span) * 255);
      if (invert) g = 255 - g;
      const idx = i * 4;
      rgba[idx] = g;
      rgba[idx + 1] = g;
      rgba[idx + 2] = g;
      rgba[idx + 3] = 255;
    }
    return rgba;
  }

  const s0 = segments[0];
  for (let i = 0; i < pixelCount; i++) {
    const g = invert ? 255 - s0[i] : s0[i];
    const idx = i * 4;
    rgba[idx] = g;
    rgba[idx + 1] = g;
    rgba[idx + 2] = g;
    rgba[idx + 3] = 255;
  }
  return rgba;
}

// ─── Uncompressed PixelData Decoder ───────────────────────────────────────────
function decodeRawFrameToRgba(
  frameBuf: Buffer,
  width: number,
  height: number,
  opts: {
    samplesPerPixel: number;
    photometric: string;
    planarConfiguration: number;
    bitsAllocated: number;
    pixelRepresentation: number;
    bigEndian: boolean;
    windowCenter?: number;
    windowWidth?: number;
    rescaleSlope: number;
    rescaleIntercept: number;
    paletteR?: Uint8Array;
    paletteG?: Uint8Array;
    paletteB?: Uint8Array;
  }
): Uint8Array {
  const pixelCount = width * height;
  const rgba = new Uint8Array(pixelCount * 4);
  const photo = (opts.photometric || 'MONOCHROME2').toUpperCase();

  // 1. YBR_FULL_422 (2 bytes/pixel -> [Y0, Y1, Cb, Cr] per 2 pixels)
  if (photo === 'YBR_FULL_422') {
    let src = 0;
    for (let i = 0; i < pixelCount; i += 2) {
      if (src + 3 >= frameBuf.length) break;
      const y0 = frameBuf[src];
      const y1 = frameBuf[src + 1];
      const cb = frameBuf[src + 2] - 128;
      const cr = frameBuf[src + 3] - 128;
      src += 4;

      const idx0 = i * 4;
      rgba[idx0] = clampByte(y0 + 1.402 * cr);
      rgba[idx0 + 1] = clampByte(y0 - 0.344136 * cb - 0.714136 * cr);
      rgba[idx0 + 2] = clampByte(y0 + 1.772 * cb);
      rgba[idx0 + 3] = 255;

      if (i + 1 < pixelCount) {
        const idx1 = (i + 1) * 4;
        rgba[idx1] = clampByte(y1 + 1.402 * cr);
        rgba[idx1 + 1] = clampByte(y1 - 0.344136 * cb - 0.714136 * cr);
        rgba[idx1 + 2] = clampByte(y1 + 1.772 * cb);
        rgba[idx1 + 3] = 255;
      }
    }
    return rgba;
  }

  // 2. Color 3-channel (RGB or YBR_FULL / YBR_RCT)
  if (opts.samplesPerPixel === 3) {
    const isYbr = photo.startsWith('YBR');
    const isPlanar = opts.planarConfiguration === 1;
    for (let i = 0; i < pixelCount; i++) {
      let c0: number;
      let c1: number;
      let c2: number;
      if (isPlanar) {
        c0 = frameBuf[i] ?? 0;
        c1 = frameBuf[pixelCount + i] ?? 0;
        c2 = frameBuf[pixelCount * 2 + i] ?? 0;
      } else {
        const s = i * 3;
        c0 = frameBuf[s] ?? 0;
        c1 = frameBuf[s + 1] ?? 0;
        c2 = frameBuf[s + 2] ?? 0;
      }
      const idx = i * 4;
      if (isYbr) {
        const cb = c1 - 128;
        const cr = c2 - 128;
        rgba[idx] = clampByte(c0 + 1.402 * cr);
        rgba[idx + 1] = clampByte(c0 - 0.344136 * cb - 0.714136 * cr);
        rgba[idx + 2] = clampByte(c0 + 1.772 * cb);
      } else {
        rgba[idx] = c0;
        rgba[idx + 1] = c1;
        rgba[idx + 2] = c2;
      }
      rgba[idx + 3] = 255;
    }
    return rgba;
  }

  // 3. PALETTE COLOR
  if (photo === 'PALETTE COLOR' && opts.paletteR && opts.paletteG && opts.paletteB) {
    for (let i = 0; i < pixelCount; i++) {
      const v =
        opts.bitsAllocated === 16
          ? i * 2 + 1 < frameBuf.length
            ? readU16(frameBuf, i * 2, opts.bigEndian)
            : 0
          : frameBuf[i] ?? 0;
      const idx = i * 4;
      rgba[idx] = opts.paletteR[v] ?? 0;
      rgba[idx + 1] = opts.paletteG[v] ?? 0;
      rgba[idx + 2] = opts.paletteB[v] ?? 0;
      rgba[idx + 3] = 255;
    }
    return rgba;
  }

  // 4. MONOCHROME1 / MONOCHROME2 (8-bit or 16-bit)
  const invert = photo === 'MONOCHROME1';
  if (opts.bitsAllocated === 16) {
    const values = new Float32Array(pixelCount);
    let minV = Infinity;
    let maxV = -Infinity;
    for (let i = 0; i < pixelCount; i++) {
      const off = i * 2;
      if (off + 2 > frameBuf.length) break;
      const rawVal =
        opts.pixelRepresentation === 1
          ? opts.bigEndian
            ? frameBuf.readInt16BE(off)
            : frameBuf.readInt16LE(off)
          : readU16(frameBuf, off, opts.bigEndian);
      const val = rawVal * opts.rescaleSlope + opts.rescaleIntercept;
      values[i] = val;
      if (val < minV) minV = val;
      if (val > maxV) maxV = val;
    }

    const low =
      opts.windowCenter !== undefined && opts.windowWidth && opts.windowWidth > 1
        ? opts.windowCenter - opts.windowWidth / 2
        : minV;
    const high =
      opts.windowCenter !== undefined && opts.windowWidth && opts.windowWidth > 1
        ? opts.windowCenter + opts.windowWidth / 2
        : maxV;
    const span = Math.max(1, high - low);

    for (let i = 0; i < pixelCount; i++) {
      let g = clampByte(((values[i] - low) / span) * 255);
      if (invert) g = 255 - g;
      const idx = i * 4;
      rgba[idx] = g;
      rgba[idx + 1] = g;
      rgba[idx + 2] = g;
      rgba[idx + 3] = 255;
    }
    return rgba;
  }

  // 8-bit grayscale
  for (let i = 0; i < pixelCount; i++) {
    const raw = frameBuf[i] ?? 0;
    const g = invert ? 255 - raw : raw;
    const idx = i * 4;
    rgba[idx] = g;
    rgba[idx + 1] = g;
    rgba[idx + 2] = g;
    rgba[idx + 3] = 255;
  }
  return rgba;
}

function parsePaletteLut(buf: Buffer, start: number, len: number, bigEndian: boolean): Uint8Array {
  // Palette LUT data can be 8-bit or 16-bit entries; normalize to 8-bit
  if (len >= 512) {
    const count = Math.floor(len / 2);
    const out = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      const v = readU16(buf, start + i * 2, bigEndian);
      out[i] = v > 255 ? v >> 8 : v;
    }
    return out;
  }
  return new Uint8Array(buf.subarray(start, start + len));
}

// ─── Main Converter ───────────────────────────────────────────────────────────
export class DicomConverter {
  private static maxCacheEntries = 250;

  static convertToCache(fullPath: string, cacheRootDir: string): DicomConvertedResult | null {
    try {
      const baseLower = path.basename(fullPath).toLowerCase();
      if (SKIP_NON_DICOM_NAMES.has(baseLower)) {
        return null;
      }

      const stat = fs.statSync(fullPath);
      if (!stat.isFile() || stat.size < 128 || stat.size > 250 * 1024 * 1024) {
        return null;
      }

      const cacheKey = crypto
        .createHash('sha1')
        .update(`${fullPath}|${stat.size}|${Math.floor(stat.mtimeMs)}`)
        .digest('hex')
        .slice(0, 24);

      const entryDir = path.join(cacheRootDir, cacheKey);
      const manifestPath = path.join(entryDir, 'manifest.json');

      // Fast path: already converted and cached
      if (fs.existsSync(manifestPath)) {
        try {
          const cached = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as DicomConvertedResult;
          const checkOutput = path.join(cacheRootDir, cached.outputRelPath);
          if (fs.existsSync(checkOutput)) {
            return cached;
          }
        } catch {}
      }

      let buf = fs.readFileSync(fullPath);

      // Handle Orthanc zlib-compressed files (StorageCompression: true)
      if (buf.length >= 2 && isZlibHeader(buf[0], buf[1])) {
        try {
          const inflated = zlib.inflateSync(buf);
          if (inflated.length >= 132 && inflated.toString('ascii', 128, 132) === 'DICM') {
            buf = inflated;
          }
        } catch {}
      }

      const hasPreamble = buf.length >= 132 && buf.toString('ascii', 128, 132) === 'DICM';
      let pos = hasPreamble ? 132 : 0;

      // 1. Parse Group 0002 Meta Header (always Explicit VR Little Endian)
      let transferSyntax = '1.2.840.10008.1.2.1';
      if (!hasPreamble && buf.length >= 8) {
        const firstVr = buf.toString('ascii', 4, 6);
        if (!KNOWN_EXPLICIT_VRS.has(firstVr)) {
          transferSyntax = '1.2.840.10008.1.2'; // Implicit VR Little Endian
        }
      }
      let metaEnd = pos;
      if (hasPreamble) {
        while (pos + 8 <= buf.length) {
          const group = buf.readUInt16LE(pos);
          if (group !== 0x0002) break;
          const elem = buf.readUInt16LE(pos + 2);
          const vr = buf.toString('ascii', pos + 4, pos + 6);
          let valLen: number;
          let valStart: number;
          if (LONG_VRS.has(vr)) {
            valLen = buf.readUInt32LE(pos + 8);
            valStart = pos + 12;
          } else {
            valLen = buf.readUInt16LE(pos + 6);
            valStart = pos + 8;
          }
          if (elem === 0x0000 && valLen === 4) {
            const groupLen = buf.readUInt32LE(valStart);
            metaEnd = valStart + valLen + groupLen;
          } else if (elem === 0x0010) {
            transferSyntax = readStr(buf, valStart, valLen);
          }
          pos = valStart + valLen;
        }
        if (metaEnd > pos && metaEnd < buf.length) {
          pos = metaEnd;
        }
      }

      // Handle Deflated Explicit VR Little Endian
      if (transferSyntax === '1.2.840.10008.1.2.1.99') {
        try {
          buf = zlib.inflateRawSync(buf.subarray(pos));
          pos = 0;
        } catch {
          return null;
        }
      }

      const isImplicitVr = transferSyntax === '1.2.840.10008.1.2';
      const isBigEndian = transferSyntax === '1.2.840.10008.1.2.2';

      // 2. Parse Dataset Tags up to PixelData (7FE0,0010)
      let rows = 0;
      let columns = 0;
      let samplesPerPixel = 1;
      let photometric = 'MONOCHROME2';
      let planarConfiguration = 0;
      let bitsAllocated = 8;
      let pixelRepresentation = 0;
      let numberOfFrames = 1;
      let cineRate: number | undefined;
      let frameTimeMs: number | undefined;
      let windowCenter: number | undefined;
      let windowWidth: number | undefined;
      let rescaleSlope = 1;
      let rescaleIntercept = 0;
      let patientName: string | undefined;
      let studyDate: string | undefined;
      let modality: string | undefined;
      let paletteR: Uint8Array | undefined;
      let paletteG: Uint8Array | undefined;
      let paletteB: Uint8Array | undefined;

      let pixelDataStart = -1;
      let pixelDataLen = 0;
      let pixelDataEncapsulated = false;

      while (pos + 8 <= buf.length) {
        const group = readU16(buf, pos, isBigEndian);
        const elem = readU16(buf, pos + 2, isBigEndian);

        let vr = '';
        let valLen = 0;
        let valStart = 0;

        if (group === 0xfffe) {
          valLen = readU32(buf, pos + 4, isBigEndian);
          pos += 8 + (valLen === 0xffffffff ? 0 : valLen);
          continue;
        }

        if (isImplicitVr) {
          valLen = readU32(buf, pos + 4, false);
          valStart = pos + 8;
        } else {
          vr = buf.toString('ascii', pos + 4, pos + 6);
          if (LONG_VRS.has(vr)) {
            if (pos + 12 > buf.length) break;
            valLen = readU32(buf, pos + 8, isBigEndian);
            valStart = pos + 12;
          } else {
            valLen = readU16(buf, pos + 6, isBigEndian);
            valStart = pos + 8;
          }
        }

        // PixelData (7FE0,0010)
        if (group === 0x7fe0 && elem === 0x0010) {
          pixelDataStart = valStart;
          pixelDataLen = valLen;
          pixelDataEncapsulated = valLen === 0xffffffff;
          break;
        }

        if (valLen === 0xffffffff) {
          pos = skipUndefinedSequence(buf, valStart, isBigEndian);
          continue;
        }

        const valEnd = Math.min(valStart + valLen, buf.length);

        if (group === 0x0008 && elem === 0x0020) {
          studyDate = readStr(buf, valStart, valEnd - valStart);
        } else if (group === 0x0008 && elem === 0x0060) {
          modality = readStr(buf, valStart, valEnd - valStart);
        } else if (group === 0x0010 && elem === 0x0010) {
          patientName = readStr(buf, valStart, valEnd - valStart).replace(/\^+/g, ' ').trim();
        } else if (group === 0x0018 && elem === 0x0040) {
          cineRate = parseFirstNumber(readStr(buf, valStart, valEnd - valStart));
        } else if (group === 0x0018 && elem === 0x1063) {
          frameTimeMs = parseFirstNumber(readStr(buf, valStart, valEnd - valStart));
        } else if (group === 0x0028) {
          switch (elem) {
            case 0x0002:
              if (valLen >= 2) samplesPerPixel = readU16(buf, valStart, isBigEndian);
              break;
            case 0x0004:
              photometric = readStr(buf, valStart, valEnd - valStart);
              break;
            case 0x0006:
              if (valLen >= 2) planarConfiguration = readU16(buf, valStart, isBigEndian);
              break;
            case 0x0008: {
              const nf = parseFirstNumber(readStr(buf, valStart, valEnd - valStart));
              if (nf && nf > 0) numberOfFrames = Math.floor(nf);
              break;
            }
            case 0x0010:
              if (valLen >= 2) rows = readU16(buf, valStart, isBigEndian);
              break;
            case 0x0011:
              if (valLen >= 2) columns = readU16(buf, valStart, isBigEndian);
              break;
            case 0x0100:
              if (valLen >= 2) bitsAllocated = readU16(buf, valStart, isBigEndian);
              break;
            case 0x0103:
              if (valLen >= 2) pixelRepresentation = readU16(buf, valStart, isBigEndian);
              break;
            case 0x1050:
              windowCenter = parseFirstNumber(readStr(buf, valStart, valEnd - valStart));
              break;
            case 0x1051:
              windowWidth = parseFirstNumber(readStr(buf, valStart, valEnd - valStart));
              break;
            case 0x1052: {
              const ri = parseFirstNumber(readStr(buf, valStart, valEnd - valStart));
              if (ri !== undefined) rescaleIntercept = ri;
              break;
            }
            case 0x1053: {
              const rs = parseFirstNumber(readStr(buf, valStart, valEnd - valStart));
              if (rs !== undefined && rs !== 0) rescaleSlope = rs;
              break;
            }
            case 0x1201:
              paletteR = parsePaletteLut(buf, valStart, valEnd - valStart, isBigEndian);
              break;
            case 0x1202:
              paletteG = parsePaletteLut(buf, valStart, valEnd - valStart, isBigEndian);
              break;
            case 0x1203:
              paletteB = parsePaletteLut(buf, valStart, valEnd - valStart, isBigEndian);
              break;
          }
        }

        pos = valEnd;
      }

      if (pixelDataStart < 0) {
        return null;
      }

      const fps = Math.max(
        4,
        Math.min(
          30,
          Math.round(
            cineRate && cineRate > 0
              ? cineRate
              : frameTimeMs && frameTimeMs > 0
                ? 1000 / frameTimeMs
                : 15
          )
        )
      );

      fs.mkdirSync(entryDir, { recursive: true });

      // 3A. Encapsulated PixelData (JPEG / MPEG4-H264 / RLE)
      if (pixelDataEncapsulated) {
        const { fragments } = extractEncapsulatedFragments(buf, pixelDataStart, isBigEndian);
        if (fragments.length === 0) return null;

        // Encapsulated MPEG2 / H.264 / MP4 video
        const isVideoTs =
          transferSyntax.startsWith('1.2.840.10008.1.2.4.10');
        if (isVideoTs) {
          const videoBuf = Buffer.concat(fragments);
          const videoName = 'video.mp4';
          fs.writeFileSync(path.join(entryDir, videoName), videoBuf);
          const result: DicomConvertedResult = {
            cacheKey,
            kind: 'video',
            ext: '.mp4',
            mimeType: 'video/mp4',
            isDicomCine: false,
            outputRelPath: `${cacheKey}/${videoName}`,
            fps,
            frameCount: Math.max(1, numberOfFrames),
            width: columns,
            height: rows,
            patientName,
            studyDate,
            modality,
            transferSyntax,
          };
          fs.writeFileSync(manifestPath, JSON.stringify(result));
          this.pruneCache(cacheRootDir);
          return result;
        }

        // Encapsulated RLE Lossless
        if (transferSyntax === '1.2.840.10008.1.2.5' && rows > 0 && columns > 0) {
          const maxFrames = Math.min(fragments.length, 240);
          const frameRelPaths: string[] = [];
          for (let f = 0; f < maxFrames; f++) {
            const rgba = decodeRleFrameToRgba(
              fragments[f],
              columns,
              rows,
              samplesPerPixel,
              photometric,
              bitsAllocated
            );
            if (!rgba) continue;
            const pngBuf = encodeRgbaToPng(columns, rows, rgba);
            const fname = `frame_${String(f).padStart(4, '0')}.png`;
            fs.writeFileSync(path.join(entryDir, fname), pngBuf);
            frameRelPaths.push(`${cacheKey}/${fname}`);
          }
          if (frameRelPaths.length === 0) return null;

          const isMulti = frameRelPaths.length > 1;
          const result: DicomConvertedResult = {
            cacheKey,
            kind: isMulti ? 'video' : 'image',
            ext: isMulti ? '.webm' : '.png',
            mimeType: isMulti ? 'video/webm' : 'image/png',
            isDicomCine: isMulti,
            outputRelPath: frameRelPaths[0],
            posterRelPath: frameRelPaths[0],
            frameRelPaths,
            fps,
            frameCount: frameRelPaths.length,
            width: columns,
            height: rows,
            patientName,
            studyDate,
            modality,
            transferSyntax,
          };
          fs.writeFileSync(manifestPath, JSON.stringify(result));
          this.pruneCache(cacheRootDir);
          return result;
        }

        // Encapsulated JPEG (Baseline / Extended — #1 Ultrasound format)
        const jpegFrames = extractJpegFrames(fragments, numberOfFrames);
        if (jpegFrames.length === 0) return null;

        const maxFrames = Math.min(jpegFrames.length, 240);
        const frameRelPaths: string[] = [];
        for (let f = 0; f < maxFrames; f++) {
          const fname = `frame_${String(f).padStart(4, '0')}.jpg`;
          fs.writeFileSync(path.join(entryDir, fname), jpegFrames[f]);
          frameRelPaths.push(`${cacheKey}/${fname}`);
        }

        const isMulti = frameRelPaths.length > 1;
        const result: DicomConvertedResult = {
          cacheKey,
          kind: isMulti ? 'video' : 'image',
          ext: isMulti ? '.webm' : '.jpg',
          mimeType: isMulti ? 'video/webm' : 'image/jpeg',
          isDicomCine: isMulti,
          outputRelPath: frameRelPaths[0],
          posterRelPath: frameRelPaths[0],
          frameRelPaths,
          fps,
          frameCount: frameRelPaths.length,
          width: columns,
          height: rows,
          patientName,
          studyDate,
          modality,
          transferSyntax,
        };
        fs.writeFileSync(manifestPath, JSON.stringify(result));
        this.pruneCache(cacheRootDir);
        return result;
      }

      // 3B. Uncompressed PixelData
      if (rows <= 0 || columns <= 0) return null;
      const bytesPerSample = Math.max(1, Math.ceil(bitsAllocated / 8));
      const frameByteSize =
        photometric.toUpperCase() === 'YBR_FULL_422'
          ? rows * columns * 2
          : rows * columns * samplesPerPixel * bytesPerSample;

      if (frameByteSize <= 0) return null;

      const availableBytes = Math.min(pixelDataLen, buf.length - pixelDataStart);
      const actualFrames = Math.max(
        1,
        Math.min(numberOfFrames, Math.floor(availableBytes / frameByteSize), 240)
      );

      const frameRelPaths: string[] = [];
      for (let f = 0; f < actualFrames; f++) {
        const fStart = pixelDataStart + f * frameByteSize;
        const fBuf = buf.subarray(fStart, fStart + frameByteSize);
        const rgba = decodeRawFrameToRgba(fBuf, columns, rows, {
          samplesPerPixel,
          photometric,
          planarConfiguration,
          bitsAllocated,
          pixelRepresentation,
          bigEndian: isBigEndian,
          windowCenter,
          windowWidth,
          rescaleSlope,
          rescaleIntercept,
          paletteR,
          paletteG,
          paletteB,
        });
        const pngBuf = encodeRgbaToPng(columns, rows, rgba);
        const fname = `frame_${String(f).padStart(4, '0')}.png`;
        fs.writeFileSync(path.join(entryDir, fname), pngBuf);
        frameRelPaths.push(`${cacheKey}/${fname}`);
      }

      if (frameRelPaths.length === 0) return null;

      const isMulti = frameRelPaths.length > 1;
      const result: DicomConvertedResult = {
        cacheKey,
        kind: isMulti ? 'video' : 'image',
        ext: isMulti ? '.webm' : '.png',
        mimeType: isMulti ? 'video/webm' : 'image/png',
        isDicomCine: isMulti,
        outputRelPath: frameRelPaths[0],
        posterRelPath: frameRelPaths[0],
        frameRelPaths,
        fps,
        frameCount: frameRelPaths.length,
        width: columns,
        height: rows,
        patientName,
        studyDate,
        modality,
        transferSyntax,
      };
      fs.writeFileSync(manifestPath, JSON.stringify(result));
      this.pruneCache(cacheRootDir);
      return result;
    } catch {
      return null;
    }
  }

  private static pruneCache(cacheRootDir: string) {
    try {
      const dirs = fs
        .readdirSync(cacheRootDir)
        .map((name) => {
          const full = path.join(cacheRootDir, name);
          try {
            const st = fs.statSync(full);
            return st.isDirectory() ? { full, mtimeMs: st.mtimeMs } : null;
          } catch {
            return null;
          }
        })
        .filter((x): x is { full: string; mtimeMs: number } => Boolean(x));

      if (dirs.length <= this.maxCacheEntries) return;
      dirs.sort((a, b) => b.mtimeMs - a.mtimeMs);
      for (const old of dirs.slice(this.maxCacheEntries)) {
        try {
          fs.rmSync(old.full, { recursive: true, force: true });
        } catch {}
      }
    } catch {}
  }
}
