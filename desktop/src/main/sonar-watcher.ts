import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { app, BrowserWindow, protocol } from 'electron';
import { DicomConverter, isDicomFileQuick } from './dicom-converter';

export interface SonarWatchFile {
  name: string;
  relPath?: string;
  kind: 'video' | 'image';
  ext: string;
  mimeType: string;
  size: number;
  mtimeMs: number;
  streamUrl: string;
  isChromiumPlayable: boolean;
  isDicom?: boolean;
  isDicomCine?: boolean;
  dicomCineFrames?: string[];
  dicomCineFps?: number;
  dicomMeta?: {
    patientName?: string;
    studyDate?: string;
    modality?: string;
    frameCount?: number;
  };
}

export interface SonarWatchState {
  folder: string | null;
  isWatching: boolean;
  folderExists: boolean;
  autoAttach: boolean;
  files: SonarWatchFile[];
  supportedExtensions: string[];
  error?: string;
}

const VIDEO_EXT_MIME: Record<string, { mime: string; chromiumPlayable: boolean }> = {
  '.mp4': { mime: 'video/mp4', chromiumPlayable: true },
  '.m4v': { mime: 'video/mp4', chromiumPlayable: true },
  '.webm': { mime: 'video/webm', chromiumPlayable: true },
  '.mov': { mime: 'video/quicktime', chromiumPlayable: true },
  '.avi': { mime: 'video/x-msvideo', chromiumPlayable: false },
  '.mkv': { mime: 'video/x-matroska', chromiumPlayable: true },
};

const IMAGE_EXT_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.bmp': 'image/bmp',
  '.webp': 'image/webp',
};

const DICOM_EXTS = ['.dcm', '.dsm', '.dicom', '.ima'];

const ALL_SUPPORTED_EXTS = [
  ...Object.keys(VIDEO_EXT_MIME),
  ...Object.keys(IMAGE_EXT_MIME),
  ...DICOM_EXTS,
];

const MAX_SCAN_DEPTH = 4;

interface FileSnapshot {
  size: number;
  mtimeMs: number;
  stableTicks: number;
  announced: boolean;
}

/**
 * Watches a configured Ultrasound / Sonar export folder in real time on Windows.
 * Supports:
 * - Standard videos & images (.mp4, .webm, .mov, .avi, .mkv, .jpg, .png, .bmp, .webp)
 * - DICOM files (.dcm, .dsm, .dicom, .ima) AND extensionless Orthanc DICOM files
 *   nested in subdirectories (e.g. \\192.168.1.51\video sonar\5d\17\<uuid>)
 * Automatically converts DICOM single-frame images to JPG/PNG and multi-frame Cine Loops
 * to playable frame sequences / MP4 in local cache for instant zero-friction display.
 */
export class SonarWatcher {
  private static watchFolder: string | null = null;
  private static fsWatcher: fs.FSWatcher | null = null;
  private static pollTimer: NodeJS.Timeout | null = null;
  private static debounceTimer: NodeJS.Timeout | null = null;
  private static snapshots = new Map<string, FileSnapshot>();
  private static relPathMap = new Map<string, string>();
  private static isInitialScanDone = false;
  private static protocolRegistered = false;
  private static autoAttachEnabled = true;
  private static activeTargetWebContentsId: number | null = null;

  private static getDicomCacheDir(): string {
    const dir = path.join(app.getPath('userData'), 'sonar-dicom-cache');
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    } catch {}
    return dir;
  }

  static setAutoAttach(enabled: boolean) {
    this.autoAttachEnabled = Boolean(enabled);
    this.broadcast('sonar:files-updated', this.getState());
  }

  static getAutoAttach(): boolean {
    return this.autoAttachEnabled;
  }

  static setActiveTargetWebContentsId(webContentsId: number | null) {
    this.activeTargetWebContentsId = webContentsId;
  }

  static getSupportedExtensions(): string[] {
    return ALL_SUPPORTED_EXTS;
  }

  /**
   * Must be called BEFORE app.whenReady() in Electron main process.
   */
  static registerSchemePrivileges() {
    protocol.registerSchemesAsPrivileged([
      {
        scheme: 'sonar-local',
        privileges: {
          standard: true,
          secure: true,
          supportFetchAPI: true,
          stream: true,
          bypassCSP: true,
        },
      },
    ]);
  }

  /**
   * Must be called inside app.whenReady().
   * Streams files strictly from the configured watch folder (including subdirectories)
   * or from the converted DICOM cache with full HTTP Range (206) support.
   */
  static registerProtocolHandler() {
    if (this.protocolRegistered) return;
    this.protocolRegistered = true;

    protocol.handle('sonar-local', async (request) => {
      try {
        const parsed = new URL(request.url);
        const host = parsed.hostname.toLowerCase();
        const rawRel = decodeURIComponent(parsed.pathname || '').replace(/^\/+/, '');
        if (!rawRel || rawRel.includes('..')) {
          return new Response('Invalid file path', { status: 400 });
        }

        let resolvedRoot: string;
        if (host === 'dicom-cache') {
          resolvedRoot = path.resolve(this.getDicomCacheDir());
        } else {
          if (!this.watchFolder) {
            return new Response('Sonar watch folder not configured', { status: 404 });
          }
          resolvedRoot = path.resolve(this.watchFolder);
        }

        const fullPath = path.resolve(resolvedRoot, rawRel);
        if (!fullPath.startsWith(resolvedRoot + path.sep) && fullPath !== resolvedRoot) {
          return new Response('Forbidden', { status: 403 });
        }

        if (!fs.existsSync(fullPath)) {
          return new Response('Not found', { status: 404 });
        }

        const stat = await fs.promises.stat(fullPath);
        if (!stat.isFile()) {
          return new Response('Not a file', { status: 404 });
        }

        const ext = path.extname(fullPath).toLowerCase();
        const mimeType =
          VIDEO_EXT_MIME[ext]?.mime || IMAGE_EXT_MIME[ext] || 'application/octet-stream';
        const fileSize = stat.size;
        const rangeHeader = request.headers.get('range');

        if (rangeHeader) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
          if (!match) {
            return new Response(null, {
              status: 416,
              headers: { 'Content-Range': `bytes */${fileSize}` },
            });
          }

          const start = match[1] ? parseInt(match[1], 10) : 0;
          const end = match[2] ? Math.min(parseInt(match[2], 10), fileSize - 1) : fileSize - 1;
          if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
            return new Response(null, {
              status: 416,
              headers: { 'Content-Range': `bytes */${fileSize}` },
            });
          }

          const chunkSize = end - start + 1;
          const nodeStream = fs.createReadStream(fullPath, { start, end });
          const webStream = Readable.toWeb(nodeStream) as ReadableStream;

          return new Response(webStream, {
            status: 206,
            headers: {
              'Content-Type': mimeType,
              'Content-Length': String(chunkSize),
              'Content-Range': `bytes ${start}-${end}/${fileSize}`,
              'Accept-Ranges': 'bytes',
              'Cache-Control': 'no-store',
            },
          });
        }

        const nodeStream = fs.createReadStream(fullPath);
        const webStream = Readable.toWeb(nodeStream) as ReadableStream;
        return new Response(webStream, {
          status: 200,
          headers: {
            'Content-Type': mimeType,
            'Content-Length': String(fileSize),
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'no-store',
          },
        });
      } catch (err: any) {
        return new Response(err?.message || 'Error reading sonar file', { status: 500 });
      }
    });
  }

  static resolveSafeFilePath(fileName: string): string | null {
    if (!this.watchFolder) return null;
    const mapped = this.relPathMap.get(fileName);
    const candidateRel = mapped || fileName;
    if (!candidateRel || candidateRel.includes('..')) return null;

    const resolvedRoot = path.resolve(this.watchFolder);
    const fullPath = path.resolve(resolvedRoot, candidateRel);
    if (!fullPath.startsWith(resolvedRoot + path.sep)) return null;
    if (!fs.existsSync(fullPath)) return null;
    return fullPath;
  }

  static start(folderPath?: string | null): SonarWatchState {
    this.stop();

    const cleanPath = folderPath ? path.resolve(folderPath.trim()) : null;
    this.watchFolder = cleanPath;
    this.snapshots.clear();
    this.relPathMap.clear();
    this.isInitialScanDone = false;

    if (!cleanPath) {
      return this.getState();
    }

    if (!fs.existsSync(cleanPath)) {
      return {
        folder: cleanPath,
        isWatching: false,
        folderExists: false,
        autoAttach: this.autoAttachEnabled,
        files: [],
        supportedExtensions: ALL_SUPPORTED_EXTS,
        error: 'المجلد المحدد غير موجود حالياً',
      };
    }

    // Initial scan marks already-existing files as announced (no spurious "new" toast on startup)
    const initialFiles = this.scanFiles(true);
    this.isInitialScanDone = true;

    try {
      // recursive: true is supported on Windows so nested Orthanc/study folders trigger instantly
      this.fsWatcher = fs.watch(cleanPath, { persistent: false, recursive: true }, () => {
        this.scheduleScan(450);
      });
      this.fsWatcher.on('error', () => {
        // Fallback polling continues smoothly even if fs.watch drops on a network share
      });
    } catch {
      try {
        this.fsWatcher = fs.watch(cleanPath, { persistent: false }, () => {
          this.scheduleScan(450);
        });
        this.fsWatcher.on('error', () => {});
      } catch {
        // Fallback polling handles folders where fs.watch is unavailable
      }
    }

    // Periodic 4s fallback scan (crucial for UNC network shares like \\192.168.1.51\video sonar)
    this.pollTimer = setInterval(() => {
      const wins = BrowserWindow.getAllWindows();
      if (wins.length > 0 && wins.every((w) => w.isMinimized())) {
        return;
      }
      this.scanFiles(false);
    }, 4000);

    return {
      folder: cleanPath,
      isWatching: true,
      folderExists: true,
      autoAttach: this.autoAttachEnabled,
      files: initialFiles,
      supportedExtensions: ALL_SUPPORTED_EXTS,
    };
  }

  static stop() {
    if (this.fsWatcher) {
      try {
        this.fsWatcher.close();
      } catch {}
      this.fsWatcher = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  static getState(): SonarWatchState {
    if (!this.watchFolder) {
      return {
        folder: null,
        isWatching: false,
        folderExists: false,
        autoAttach: this.autoAttachEnabled,
        files: [],
        supportedExtensions: ALL_SUPPORTED_EXTS,
      };
    }

    const exists = fs.existsSync(this.watchFolder);
    const files = exists ? this.buildFileList() : [];
    return {
      folder: this.watchFolder,
      isWatching: Boolean(this.pollTimer && exists),
      folderExists: exists,
      autoAttach: this.autoAttachEnabled,
      files,
      supportedExtensions: ALL_SUPPORTED_EXTS,
      error: exists ? undefined : 'المجلد المحدد غير متاح حالياً',
    };
  }

  static refreshAndList(): SonarWatchState {
    if (this.watchFolder && fs.existsSync(this.watchFolder)) {
      this.scanFiles(false);
    }
    return this.getState();
  }

  private static scheduleScan(delayMs: number) {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      this.scanFiles(false);
    }, delayMs);
  }

  /**
   * Recursively collects candidate media/DICOM files up to MAX_SCAN_DEPTH,
   * then keeps the newest 60 files (so large Orthanc folders stay super fast).
   */
  private static collectCandidatesRecursive(
    rootDir: string,
    currentDir: string,
    depth: number,
    out: Array<{ fullPath: string; relPath: string; baseName: string; ext: string; size: number; mtimeMs: number }>
  ) {
    if (depth > MAX_SCAN_DEPTH || out.length >= 600) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const name = entry.name;
      if (
        name.startsWith('.') ||
        name.endsWith('.tmp') ||
        name.endsWith('.part') ||
        name === 'Thumbs.db' ||
        name === 'desktop.ini' ||
        name.startsWith('index') // Skip Orthanc SQLite index files
      ) {
        continue;
      }

      const fullPath = path.join(currentDir, name);

      if (entry.isDirectory()) {
        if (depth < MAX_SCAN_DEPTH) {
          this.collectCandidatesRecursive(rootDir, fullPath, depth + 1, out);
        }
        continue;
      }

      if (!entry.isFile()) continue;

      const ext = path.extname(name).toLowerCase();
      const isStandardMedia = Boolean(VIDEO_EXT_MIME[ext] || IMAGE_EXT_MIME[ext]);
      const isExplicitDicom = DICOM_EXTS.includes(ext);
      const isExtensionlessCandidate = !ext && name.length >= 8;

      if (!isStandardMedia && !isExplicitDicom && !isExtensionlessCandidate) {
        continue;
      }

      try {
        const stat = fs.statSync(fullPath);
        if (!stat.isFile() || stat.size <= 0) continue;
        // Skip tiny extensionless non-DICOM metadata files (< 512 bytes)
        if (isExtensionlessCandidate && stat.size < 512) continue;

        const relPath = path.relative(rootDir, fullPath).split(path.sep).join('/');
        out.push({
          fullPath,
          relPath,
          baseName: name,
          ext,
          size: stat.size,
          mtimeMs: stat.mtimeMs,
        });
      } catch {
        // File might be locked momentarily during ultrasound capture
      }
    }
  }

  private static buildFileList(): SonarWatchFile[] {
    if (!this.watchFolder || !fs.existsSync(this.watchFolder)) return [];

    const candidates: Array<{
      fullPath: string;
      relPath: string;
      baseName: string;
      ext: string;
      size: number;
      mtimeMs: number;
    }> = [];

    this.collectCandidatesRecursive(this.watchFolder, this.watchFolder, 0, candidates);
    candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);

    const topCandidates = candidates.slice(0, 60);
    const cacheRoot = this.getDicomCacheDir();
    const items: SonarWatchFile[] = [];

    for (const c of topCandidates) {
      const videoMeta = VIDEO_EXT_MIME[c.ext];
      const imageMime = IMAGE_EXT_MIME[c.ext];

      if (videoMeta || imageMime) {
        const displayKey = c.relPath;
        this.relPathMap.set(displayKey, c.relPath);
        this.relPathMap.set(c.baseName, c.relPath);

        const encodedPath = c.relPath
          .split('/')
          .map((seg) => encodeURIComponent(seg))
          .join('/');

        items.push({
          name: c.baseName,
          relPath: c.relPath,
          kind: videoMeta ? 'video' : 'image',
          ext: c.ext,
          mimeType: videoMeta ? videoMeta.mime : imageMime,
          size: c.size,
          mtimeMs: c.mtimeMs,
          streamUrl: `sonar-local://media/${encodedPath}?v=${Math.floor(c.mtimeMs)}`,
          isChromiumPlayable: videoMeta ? videoMeta.chromiumPlayable : true,
        });
        continue;
      }

      // Check DICOM (.dcm, .dsm, .dicom, .ima, or extensionless Orthanc DICOM)
      if (!isDicomFileQuick(c.fullPath)) {
        continue;
      }

      const converted = DicomConverter.convertToCache(c.fullPath, cacheRoot);
      if (!converted) {
        continue;
      }

      this.relPathMap.set(c.baseName, c.relPath);
      this.relPathMap.set(c.relPath, c.relPath);

      const vParam = Math.floor(c.mtimeMs);
      const streamUrl = `sonar-local://dicom-cache/${converted.outputRelPath}?v=${vParam}`;
      const cineFrameUrls = converted.isDicomCine
        ? (converted.frameRelPaths || []).map(
            (rel) => `sonar-local://dicom-cache/${rel}?v=${vParam}`
          )
        : undefined;

      const cleanBase = c.ext ? c.baseName.slice(0, -c.ext.length) : c.baseName;
      const friendlyName = `${cleanBase}${converted.ext}`;
      this.relPathMap.set(friendlyName, c.relPath);

      items.push({
        name: friendlyName,
        relPath: c.relPath,
        kind: converted.kind,
        ext: converted.ext,
        mimeType: converted.mimeType,
        size: c.size,
        mtimeMs: c.mtimeMs,
        streamUrl,
        isChromiumPlayable: true,
        isDicom: true,
        isDicomCine: converted.isDicomCine,
        dicomCineFrames: cineFrameUrls,
        dicomCineFps: converted.fps,
        dicomMeta: {
          patientName: converted.patientName,
          studyDate: converted.studyDate,
          modality: converted.modality,
          frameCount: converted.frameCount,
        },
      });
    }

    return items;
  }

  private static scanFiles(isInitial: boolean): SonarWatchFile[] {
    const files = this.buildFileList();
    const currentKeys = new Set(files.map((f) => f.relPath || f.name));

    let listChanged = false;
    const newlyReadyFiles: SonarWatchFile[] = [];

    // Remove deleted files from snapshot map
    for (const key of Array.from(this.snapshots.keys())) {
      if (!currentKeys.has(key)) {
        this.snapshots.delete(key);
        listChanged = true;
      }
    }

    for (const file of files) {
      const snapKey = file.relPath || file.name;
      const prev = this.snapshots.get(snapKey);
      if (isInitial) {
        this.snapshots.set(snapKey, {
          size: file.size,
          mtimeMs: file.mtimeMs,
          stableTicks: 2,
          announced: true,
        });
        continue;
      }

      if (!prev) {
        // First time seeing this file: wait one quick re-check to ensure writer finished flushing
        this.snapshots.set(snapKey, {
          size: file.size,
          mtimeMs: file.mtimeMs,
          stableTicks: 0,
          announced: false,
        });
        this.scheduleScan(650);
        continue;
      }

      if (prev.size === file.size && prev.mtimeMs === file.mtimeMs) {
        prev.stableTicks += 1;
        if (!prev.announced && prev.stableTicks >= 1) {
          prev.announced = true;
          listChanged = true;
          newlyReadyFiles.push(file);
        }
      } else {
        // Still being written by ultrasound machine; wait until size stabilizes
        prev.size = file.size;
        prev.mtimeMs = file.mtimeMs;
        prev.stableTicks = 0;
        this.scheduleScan(750);
      }
    }

    if (!isInitial && this.isInitialScanDone) {
      if (newlyReadyFiles.length > 0) {
        const targetId = this.resolveTargetExamWebContentsId();
        for (const newFile of newlyReadyFiles) {
          this.broadcastDetectedFile(newFile, targetId);
        }
      }
      if (listChanged) {
        this.broadcast('sonar:files-updated', this.getState());
      }
    }

    return files;
  }

  private static resolveTargetExamWebContentsId(): number | null {
    const windows = BrowserWindow.getAllWindows().filter(
      (w) => !w.isDestroyed() && !w.webContents.isDestroyed(),
    );
    const examWindows = windows.filter((w) => {
      try {
        return w.webContents.getURL().includes('/dashboard/examination/');
      } catch {
        return false;
      }
    });

    if (examWindows.length === 0) return null;
    if (
      this.activeTargetWebContentsId &&
      examWindows.some((w) => w.webContents.id === this.activeTargetWebContentsId)
    ) {
      return this.activeTargetWebContentsId;
    }
    return examWindows[examWindows.length - 1].webContents.id;
  }

  private static broadcastDetectedFile(file: SonarWatchFile, targetId: number | null) {
    const windows = BrowserWindow.getAllWindows();
    for (const win of windows) {
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
        try {
          const isTarget =
            this.autoAttachEnabled && targetId !== null && win.webContents.id === targetId;
          win.webContents.send('sonar:file-detected', {
            ...file,
            shouldAutoAttach: isTarget,
          });
        } catch {}
      }
    }
  }

  private static broadcast(channel: string, payload: any) {
    const windows = BrowserWindow.getAllWindows();
    for (const win of windows) {
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
        try {
          win.webContents.send(channel, payload);
        } catch {}
      }
    }
  }
}
