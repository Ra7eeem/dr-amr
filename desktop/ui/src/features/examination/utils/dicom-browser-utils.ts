/**
 * Browser-side DICOM utilities for Ultrasound / Sonar:
 * 1. Converts multi-frame DICOM frame URLs (from Electron's DicomConverter) into a
 *    real, standard playable .webm video Blob via offscreen <canvas> + MediaRecorder.
 * 2. Decodes manually uploaded .dcm / .dsm / .dicom / extensionless DICOM files directly
 *    in the browser into standard .jpg / .png / .mp4 / .webm ready for upload & playback.
 */

const DICOM_EXT_RE = /\.(dcm|dsm|dicom|ima)$/i;
const LONG_VRS = new Set([
  'OB', 'OD', 'OF', 'OL', 'OV', 'OW', 'SQ', 'SV', 'UC', 'UN', 'UR', 'UT', 'UV',
]);

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function pickSupportedWebmMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {}
  }
  return null;
}

/**
 * Compresses heavy PNG / BMP ultrasound snapshots (e.g. uncompressed DICOM exports)
 * into crisp high-quality JPEG (~92%) so permanent uploads and backups stay lightweight.
 * Leaves already-compressed JPEG/WebP/Video blobs untouched.
 */
export async function compressImageBlobToJpegIfNeeded(
  blob: Blob,
  fileName: string,
  mimeType: string,
  ext: string
): Promise<{ blob: Blob; fileName: string; mimeType: string; ext: string }> {
  const lowerMime = String(mimeType || blob.type || '').toLowerCase();
  const isConvertibleImage =
    lowerMime === 'image/png' ||
    lowerMime === 'image/bmp' ||
    /\.(png|bmp)$/i.test(fileName);

  if (!isConvertibleImage || blob.size < 180 * 1024 || typeof document === 'undefined') {
    return { blob, fileName, mimeType, ext };
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImageElement(objectUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      return { blob, fileName, mimeType, ext };
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { blob, fileName, mimeType, ext };
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const jpegBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92);
    });
    if (jpegBlob && jpegBlob.size > 0 && jpegBlob.size < blob.size) {
      const nextName = fileName.replace(/\.[^.]+$/, '') + '.jpg';
      return {
        blob: jpegBlob,
        fileName: nextName,
        mimeType: 'image/jpeg',
        ext: '.jpg',
      };
    }
    return { blob, fileName, mimeType, ext };
  } catch {
    return { blob, fileName, mimeType, ext };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Encodes an array of image frame URLs into a real, standard playable .webm video Blob.
 * Falls back cleanly to the first frame image if MediaRecorder is unavailable.
 */
export async function encodeFrameUrlsToWebmBlob(
  frameUrls: string[],
  fps = 15
): Promise<{ blob: Blob; mimeType: string; ext: string; kind: 'video' | 'image' }> {
  if (!frameUrls || frameUrls.length === 0) {
    throw new Error('لا توجد فريمات لتحويلها');
  }

  // Load images first (cap at 180 frames for snappy encoding)
  const limited = frameUrls.slice(0, 180);
  const loadedImages: HTMLImageElement[] = [];
  for (const url of limited) {
    try {
      loadedImages.push(await loadImageElement(url));
    } catch {
      // Skip corrupt frame
    }
  }

  if (loadedImages.length === 0) {
    throw new Error('تعذر تحميل فريمات ملف الـ DICOM');
  }

  const first = loadedImages[0];
  const width = first.naturalWidth || first.width || 640;
  const height = first.naturalHeight || first.height || 480;

  const mimeType = pickSupportedWebmMime();
  if (loadedImages.length === 1 || !mimeType) {
    // Fallback to single clean JPEG/PNG image
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(first, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode image'))),
        'image/jpeg',
        0.92
      );
    });
    return { blob, mimeType: 'image/jpeg', ext: '.jpg', kind: 'image' };
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  const safeFps = Math.max(4, Math.min(30, Math.round(fps || 15)));
  const frameIntervalMs = Math.max(25, Math.round(1000 / safeFps));

  const stream = canvas.captureStream(safeFps);
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 2_500_000,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      const outBlob = new Blob(chunks, { type: 'video/webm' });
      if (outBlob.size > 0) {
        resolve(outBlob);
      } else {
        reject(new Error('Generated WebM video was empty'));
      }
    };
    recorder.onerror = () => reject(new Error('MediaRecorder error while encoding DICOM Cine'));
  });

  // Draw first frame before starting so stream never begins blank
  ctx.drawImage(loadedImages[0], 0, 0, width, height);
  recorder.start(200);

  for (let i = 0; i < loadedImages.length; i++) {
    ctx.drawImage(loadedImages[i], 0, 0, width, height);
    await new Promise((r) => setTimeout(r, frameIntervalMs));
  }

  // Hold last frame briefly so player shows full loop cleanly
  await new Promise((r) => setTimeout(r, Math.min(180, frameIntervalMs)));
  recorder.stop();
  stream.getTracks().forEach((t) => t.stop());

  const webmBlob = await stopPromise;
  return {
    blob: webmBlob,
    mimeType: 'video/webm',
    ext: '.webm',
    kind: 'video',
  };
}

// ─── Browser-side DICOM Binary Detection & Conversion (Manual Upload) ─────────
export async function isDicomBrowserFile(file: File): Promise<boolean> {
  if (DICOM_EXT_RE.test(file.name)) return true;
  if (file.type === 'application/dicom') return true;
  if (file.type.startsWith('image/') || file.type.startsWith('video/')) return false;
  if (file.size < 132) return false;
  try {
    const headerBuf = await file.slice(0, 132).arrayBuffer();
    const u8 = new Uint8Array(headerBuf);
    return u8[128] === 0x44 && u8[129] === 0x49 && u8[130] === 0x43 && u8[131] === 0x4d;
  } catch {
    return false;
  }
}

function readAscii(u8: Uint8Array, start: number, len: number): string {
  let out = '';
  const end = Math.min(u8.length, start + len);
  for (let i = start; i < end; i++) {
    const ch = u8[i];
    if (ch === 0) break;
    out += String.fromCharCode(ch);
  }
  return out.trim();
}

function parseFirstNum(s?: string): number | undefined {
  if (!s) return undefined;
  const first = s.split('\\')[0]?.trim();
  if (!first) return undefined;
  const n = Number(first);
  return Number.isFinite(n) ? n : undefined;
}

function skipUndefinedSeqBrowser(view: DataView, u8: Uint8Array, start: number, be: boolean): number {
  let pos = start;
  let depth = 1;
  while (pos + 8 <= u8.length && depth > 0) {
    const g = view.getUint16(pos, !be);
    const e = view.getUint16(pos + 2, !be);
    const len = view.getUint32(pos + 4, !be);
    if (g === 0xfffe && e === 0xe0dd) {
      pos += 8;
      depth -= 1;
      continue;
    }
    if (g === 0xfffe && e === 0xe000) {
      pos += 8;
      if (len === 0xffffffff) depth += 1;
      else pos += len;
      continue;
    }
    if (g === 0xfffe && e === 0xe00d) {
      pos += 8;
      depth -= 1;
      continue;
    }
    const c0 = u8[pos + 4];
    const c1 = u8[pos + 5];
    const isAsciiVr = c0 >= 65 && c0 <= 90 && c1 >= 65 && c1 <= 90;
    if (isAsciiVr) {
      const vr = String.fromCharCode(c0, c1);
      if (LONG_VRS.has(vr)) {
        if (pos + 12 > u8.length) return u8.length;
        const vLen = view.getUint32(pos + 8, !be);
        pos += 12;
        if (vLen === 0xffffffff) depth += 1;
        else pos += vLen;
      } else {
        const vLen = view.getUint16(pos + 6, !be);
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
  return Math.min(pos, u8.length);
}

function concatUint8(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(new ArrayBuffer(total));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function rgbaToBlob(rgba: Uint8Array, width: number, height: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('Canvas unavailable'));
  const clamped = new Uint8ClampedArray(new ArrayBuffer(rgba.byteLength));
  clamped.set(rgba);
  const imgData = new ImageData(clamped, width, height);
  ctx.putImageData(imgData, 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png');
  });
}

function decodeRleSegBrowser(src: Uint8Array, start: number, end: number, expectedLen: number): Uint8Array {
  const out = new Uint8Array(expectedLen);
  let inPos = start;
  let outPos = 0;
  while (inPos < end && outPos < expectedLen) {
    const raw = src[inPos++];
    const n = raw > 127 ? raw - 256 : raw;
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
  }
  return out;
}

/**
 * Converts a manually selected DICOM file (.dcm / .dsm / extensionless Orthanc file)
 * into a standard browser-playable image (.jpg / .png) or video (.mp4 / .webm).
 */
export async function convertBrowserDicomFile(
  file: File
): Promise<{ blob: Blob; fileName: string; mimeType: string; ext: string; kind: 'video' | 'image' }> {
  const arrayBuf = await file.arrayBuffer();
  const u8 = new Uint8Array(arrayBuf);
  const view = new DataView(arrayBuf);

  const hasPreamble =
    u8.length >= 132 &&
    u8[128] === 0x44 &&
    u8[129] === 0x49 &&
    u8[130] === 0x43 &&
    u8[131] === 0x4d;
  let pos = hasPreamble ? 132 : 0;

  let transferSyntax = '1.2.840.10008.1.2.1';
  let metaEnd = pos;
  if (hasPreamble) {
    while (pos + 8 <= u8.length) {
      const group = view.getUint16(pos, true);
      if (group !== 0x0002) break;
      const elem = view.getUint16(pos + 2, true);
      const vr = String.fromCharCode(u8[pos + 4], u8[pos + 5]);
      let valLen: number;
      let valStart: number;
      if (LONG_VRS.has(vr)) {
        valLen = view.getUint32(pos + 8, true);
        valStart = pos + 12;
      } else {
        valLen = view.getUint16(pos + 6, true);
        valStart = pos + 8;
      }
      if (elem === 0x0000 && valLen === 4) {
        metaEnd = valStart + valLen + view.getUint32(valStart, true);
      } else if (elem === 0x0010) {
        transferSyntax = readAscii(u8, valStart, valLen);
      }
      pos = valStart + valLen;
    }
    if (metaEnd > pos && metaEnd < u8.length) pos = metaEnd;
  }

  const isImplicit = transferSyntax === '1.2.840.10008.1.2';
  const isBe = transferSyntax === '1.2.840.10008.1.2.2';

  let rows = 0;
  let cols = 0;
  let samplesPerPixel = 1;
  let photometric = 'MONOCHROME2';
  let planar = 0;
  let bitsAllocated = 8;
  let pixelRep = 0;
  let numberOfFrames = 1;
  let cineRate: number | undefined;
  let frameTimeMs: number | undefined;
  let winCenter: number | undefined;
  let winWidth: number | undefined;
  let rescaleSlope = 1;
  let rescaleIntercept = 0;

  let pixelStart = -1;
  let pixelLen = 0;
  let encapsulated = false;

  while (pos + 8 <= u8.length) {
    const group = view.getUint16(pos, !isBe);
    const elem = view.getUint16(pos + 2, !isBe);
    let valLen = 0;
    let valStart = 0;

    if (group === 0xfffe) {
      valLen = view.getUint32(pos + 4, !isBe);
      pos += 8 + (valLen === 0xffffffff ? 0 : valLen);
      continue;
    }

    if (isImplicit) {
      valLen = view.getUint32(pos + 4, true);
      valStart = pos + 8;
    } else {
      const vr = String.fromCharCode(u8[pos + 4], u8[pos + 5]);
      if (LONG_VRS.has(vr)) {
        if (pos + 12 > u8.length) break;
        valLen = view.getUint32(pos + 8, !isBe);
        valStart = pos + 12;
      } else {
        valLen = view.getUint16(pos + 6, !isBe);
        valStart = pos + 8;
      }
    }

    if (group === 0x7fe0 && elem === 0x0010) {
      pixelStart = valStart;
      pixelLen = valLen;
      encapsulated = valLen === 0xffffffff;
      break;
    }

    if (valLen === 0xffffffff) {
      pos = skipUndefinedSeqBrowser(view, u8, valStart, isBe);
      continue;
    }

    const valEnd = Math.min(valStart + valLen, u8.length);
    if (group === 0x0018 && elem === 0x0040) cineRate = parseFirstNum(readAscii(u8, valStart, valEnd - valStart));
    else if (group === 0x0018 && elem === 0x1063) frameTimeMs = parseFirstNum(readAscii(u8, valStart, valEnd - valStart));
    else if (group === 0x0028) {
      switch (elem) {
        case 0x0002: if (valLen >= 2) samplesPerPixel = view.getUint16(valStart, !isBe); break;
        case 0x0004: photometric = readAscii(u8, valStart, valEnd - valStart); break;
        case 0x0006: if (valLen >= 2) planar = view.getUint16(valStart, !isBe); break;
        case 0x0008: {
          const nf = parseFirstNum(readAscii(u8, valStart, valEnd - valStart));
          if (nf && nf > 0) numberOfFrames = Math.floor(nf);
          break;
        }
        case 0x0010: if (valLen >= 2) rows = view.getUint16(valStart, !isBe); break;
        case 0x0011: if (valLen >= 2) cols = view.getUint16(valStart, !isBe); break;
        case 0x0100: if (valLen >= 2) bitsAllocated = view.getUint16(valStart, !isBe); break;
        case 0x0103: if (valLen >= 2) pixelRep = view.getUint16(valStart, !isBe); break;
        case 0x1050: winCenter = parseFirstNum(readAscii(u8, valStart, valEnd - valStart)); break;
        case 0x1051: winWidth = parseFirstNum(readAscii(u8, valStart, valEnd - valStart)); break;
        case 0x1052: {
          const ri = parseFirstNum(readAscii(u8, valStart, valEnd - valStart));
          if (ri !== undefined) rescaleIntercept = ri;
          break;
        }
        case 0x1053: {
          const rs = parseFirstNum(readAscii(u8, valStart, valEnd - valStart));
          if (rs !== undefined && rs !== 0) rescaleSlope = rs;
          break;
        }
      }
    }
    pos = valEnd;
  }

  if (pixelStart < 0) {
    throw new Error('ملف DICOM لا يحتوي على بيانات صورة أو فيديو');
  }

  const fps = Math.max(
    4,
    Math.min(30, Math.round(cineRate && cineRate > 0 ? cineRate : frameTimeMs && frameTimeMs > 0 ? 1000 / frameTimeMs : 15))
  );
  const baseName = file.name.replace(DICOM_EXT_RE, '') || 'sonar-dicom';

  if (encapsulated) {
    const fragments: Uint8Array[] = [];
    let p = pixelStart;
    let firstItem = true;
    while (p + 8 <= u8.length) {
      const g = view.getUint16(p, !isBe);
      const e = view.getUint16(p + 2, !isBe);
      const len = view.getUint32(p + 4, !isBe);
      p += 8;
      if (g === 0xfffe && e === 0xe0dd) break;
      if (g !== 0xfffe || e !== 0xe000) break;
      const item = u8.subarray(p, Math.min(p + len, u8.length));
      p = Math.min(p + len, u8.length);
      if (firstItem) firstItem = false;
      else if (item.length > 0) fragments.push(item);
    }

    if (fragments.length === 0) throw new Error('لم يتم العثور على فريمات داخل ملف الـ DICOM');

    if (transferSyntax.startsWith('1.2.840.10008.1.2.4.10')) {
      const videoBytes = concatUint8(fragments);
      const blob = new Blob([videoBytes], { type: 'video/mp4' });
      return { blob, fileName: `${baseName}.mp4`, mimeType: 'video/mp4', ext: '.mp4', kind: 'video' };
    }

    if (transferSyntax === '1.2.840.10008.1.2.5' && rows > 0 && cols > 0) {
      const blobUrls: string[] = [];
      try {
        for (const frag of fragments.slice(0, 180)) {
          if (frag.length < 64) continue;
          const fView = new DataView(frag.buffer, frag.byteOffset, frag.byteLength);
          const numSeg = fView.getUint32(0, true);
          const offs: number[] = [];
          for (let s = 0; s < numSeg; s++) offs.push(fView.getUint32(4 + s * 4, true));
          const pxCount = rows * cols;
          const segs = offs.map((o, i) =>
            decodeRleSegBrowser(frag, o, i + 1 < offs.length ? offs[i + 1] : frag.length, pxCount)
          );
          const rgba = new Uint8Array(pxCount * 4);
          if (samplesPerPixel === 3 && segs.length >= 3) {
            const isYbr = photometric.toUpperCase().startsWith('YBR');
            for (let i = 0; i < pxCount; i++) {
              const idx = i * 4;
              if (isYbr) {
                const y = segs[0][i], cb = segs[1][i] - 128, cr = segs[2][i] - 128;
                rgba[idx] = clampByte(y + 1.402 * cr);
                rgba[idx + 1] = clampByte(y - 0.344136 * cb - 0.714136 * cr);
                rgba[idx + 2] = clampByte(y + 1.772 * cb);
              } else {
                rgba[idx] = segs[0][i]; rgba[idx + 1] = segs[1][i]; rgba[idx + 2] = segs[2][i];
              }
              rgba[idx + 3] = 255;
            }
          } else if (segs[0]) {
            const inv = photometric.toUpperCase() === 'MONOCHROME1';
            for (let i = 0; i < pxCount; i++) {
              const g = inv ? 255 - segs[0][i] : segs[0][i];
              rgba[i * 4] = g; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = g; rgba[i * 4 + 3] = 255;
            }
          }
          const pngBlob = await rgbaToBlob(rgba, cols, rows);
          if (fragments.length === 1) {
            return { blob: pngBlob, fileName: `${baseName}.png`, mimeType: 'image/png', ext: '.png', kind: 'image' };
          }
          blobUrls.push(URL.createObjectURL(pngBlob));
        }
        const encoded = await encodeFrameUrlsToWebmBlob(blobUrls, fps);
        return { ...encoded, fileName: `${baseName}${encoded.ext}` };
      } finally {
        blobUrls.forEach((u) => URL.revokeObjectURL(u));
      }
    }

    // Encapsulated JPEG frames
    const jpegFrames: Uint8Array<ArrayBuffer>[] = [];
    let cur: Uint8Array[] = [];
    for (const frag of fragments) {
      const isSoi = frag.length >= 3 && frag[0] === 0xff && frag[1] === 0xd8 && frag[2] === 0xff;
      if (isSoi && cur.length > 0) {
        jpegFrames.push(concatUint8(cur));
        cur = [frag];
      } else {
        cur.push(frag);
      }
    }
    if (cur.length > 0) jpegFrames.push(concatUint8(cur));

    if (jpegFrames.length === 1) {
      const blob = new Blob([jpegFrames[0]], { type: 'image/jpeg' });
      return { blob, fileName: `${baseName}.jpg`, mimeType: 'image/jpeg', ext: '.jpg', kind: 'image' };
    }

    const blobUrls = jpegFrames.slice(0, 180).map((f) => URL.createObjectURL(new Blob([f], { type: 'image/jpeg' })));
    try {
      const encoded = await encodeFrameUrlsToWebmBlob(blobUrls, fps);
      return { ...encoded, fileName: `${baseName}${encoded.ext}` };
    } finally {
      blobUrls.forEach((u) => URL.revokeObjectURL(u));
    }
  }

  // Uncompressed PixelData
  if (rows <= 0 || cols <= 0) {
    throw new Error('أبعاد صورة الـ DICOM غير صالحة');
  }
  const photo = photometric.toUpperCase();
  const bytesPerSample = Math.max(1, Math.ceil(bitsAllocated / 8));
  const frameBytes = photo === 'YBR_FULL_422' ? rows * cols * 2 : rows * cols * samplesPerPixel * bytesPerSample;
  const actualFrames = Math.max(1, Math.min(numberOfFrames, Math.floor(Math.min(pixelLen, u8.length - pixelStart) / frameBytes), 180));
  const pxCount = rows * cols;
  const blobUrls: string[] = [];

  try {
    for (let f = 0; f < actualFrames; f++) {
      const fOff = pixelStart + f * frameBytes;
      const rgba = new Uint8Array(pxCount * 4);
      if (photo === 'YBR_FULL_422') {
        let s = fOff;
        for (let i = 0; i < pxCount; i += 2) {
          const y0 = u8[s], y1 = u8[s + 1], cb = u8[s + 2] - 128, cr = u8[s + 3] - 128;
          s += 4;
          rgba[i * 4] = clampByte(y0 + 1.402 * cr);
          rgba[i * 4 + 1] = clampByte(y0 - 0.344136 * cb - 0.714136 * cr);
          rgba[i * 4 + 2] = clampByte(y0 + 1.772 * cb);
          rgba[i * 4 + 3] = 255;
          if (i + 1 < pxCount) {
            rgba[(i + 1) * 4] = clampByte(y1 + 1.402 * cr);
            rgba[(i + 1) * 4 + 1] = clampByte(y1 - 0.344136 * cb - 0.714136 * cr);
            rgba[(i + 1) * 4 + 2] = clampByte(y1 + 1.772 * cb);
            rgba[(i + 1) * 4 + 3] = 255;
          }
        }
      } else if (samplesPerPixel === 3) {
        const isYbr = photo.startsWith('YBR');
        for (let i = 0; i < pxCount; i++) {
          const c0 = planar === 1 ? u8[fOff + i] : u8[fOff + i * 3];
          const c1 = planar === 1 ? u8[fOff + pxCount + i] : u8[fOff + i * 3 + 1];
          const c2 = planar === 1 ? u8[fOff + pxCount * 2 + i] : u8[fOff + i * 3 + 2];
          if (isYbr) {
            const cb = c1 - 128, cr = c2 - 128;
            rgba[i * 4] = clampByte(c0 + 1.402 * cr);
            rgba[i * 4 + 1] = clampByte(c0 - 0.344136 * cb - 0.714136 * cr);
            rgba[i * 4 + 2] = clampByte(c0 + 1.772 * cb);
          } else {
            rgba[i * 4] = c0; rgba[i * 4 + 1] = c1; rgba[i * 4 + 2] = c2;
          }
          rgba[i * 4 + 3] = 255;
        }
      } else if (bitsAllocated === 16) {
        const vals = new Float32Array(pxCount);
        let minV = Infinity, maxV = -Infinity;
        for (let i = 0; i < pxCount; i++) {
          const rawV = pixelRep === 1 ? view.getInt16(fOff + i * 2, !isBe) : view.getUint16(fOff + i * 2, !isBe);
          const v = rawV * rescaleSlope + rescaleIntercept;
          vals[i] = v;
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
        const low = winCenter !== undefined && winWidth && winWidth > 1 ? winCenter - winWidth / 2 : minV;
        const high = winCenter !== undefined && winWidth && winWidth > 1 ? winCenter + winWidth / 2 : maxV;
        const span = Math.max(1, high - low);
        const inv = photo === 'MONOCHROME1';
        for (let i = 0; i < pxCount; i++) {
          let g = clampByte(((vals[i] - low) / span) * 255);
          if (inv) g = 255 - g;
          rgba[i * 4] = g; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = g; rgba[i * 4 + 3] = 255;
        }
      } else {
        const inv = photo === 'MONOCHROME1';
        for (let i = 0; i < pxCount; i++) {
          const g = inv ? 255 - u8[fOff + i] : u8[fOff + i];
          rgba[i * 4] = g; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = g; rgba[i * 4 + 3] = 255;
        }
      }

      const pngBlob = await rgbaToBlob(rgba, cols, rows);
      if (actualFrames === 1) {
        return { blob: pngBlob, fileName: `${baseName}.png`, mimeType: 'image/png', ext: '.png', kind: 'image' };
      }
      blobUrls.push(URL.createObjectURL(pngBlob));
    }

    const encoded = await encodeFrameUrlsToWebmBlob(blobUrls, fps);
    return { ...encoded, fileName: `${baseName}${encoded.ext}` };
  } finally {
    blobUrls.forEach((u) => URL.revokeObjectURL(u));
  }
}
