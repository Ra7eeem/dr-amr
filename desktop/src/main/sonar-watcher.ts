import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Readable } from 'stream';
import { app, BrowserWindow, protocol } from 'electron';
import { DicomConverter, isDicomFileQuick } from './dicom-converter';

export interface SonarWatchFile {
  name: string;
  relPath?: string;
  parentFolder?: string;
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

const MAX_SCAN_DEPTH = 16;
const MAX_CANDIDATES = 4000;
const MAX_DIRS_VISITED = 2500;
const MAX_GALLERY_FILES = 120;

const SKIP_NON_MEDIA_EXTS = new Set([
  '.txt', '.xml', '.json', '.html', '.htm', '.css', '.js', '.ts', '.map',
  '.log', '.ini', '.cfg', '.conf', '.inf', '.bat', '.cmd', '.ps1', '.sh',
  '.exe', '.dll', '.sys', '.msi', '.com', '.scr',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.csv', '.rtf',
  '.zip', '.rar', '.7z', '.tar', '.gz',
  '.db', '.sqlite', '.sqlite3', '.wal', '.shm', '.mdb',
  '.tmp', '.part', '.crdownload', '.bak', '.lnk',
]);

const LEFTOVER_INDEX_NAMES = new Set([
  'dicomdir',
  'thumbs.db',
  'desktop.ini',
  'autorun.inf',
]);

const GENERIC_BASE_RE = /^(dicom|img|image|scan|us|sonar|clip|frame|study|series|file|i?\d+)$/i;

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
   * Deep smart recursive scan (up to 16 levels) prioritized by newest modified folders first,
   * so arbitrarily nested ultrasound/DICOM export trees are always discovered immediately
   * even when the shared folder contains thousands of older patient folders.
   */
  private static collectCandidatesRecursive(
    rootDir: string,
    currentDir: string,
    depth: number,
    out: Array<{ fullPath: string; relPath: string; baseName: string; ext: string; size: number; mtimeMs: number }>,
    visitedCounter: { dirs: number }
  ) {
    if (depth > MAX_SCAN_DEPTH || out.length >= MAX_CANDIDATES || visitedCounter.dirs >= MAX_DIRS_VISITED) {
      return;
    }
    visitedCounter.dirs += 1;

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    const subDirs: Array<{ fullPath: string; mtimeMs: number }> = [];

    for (const entry of entries) {
      const name = entry.name;
      const lowerName = name.toLowerCase();
      if (
        name.startsWith('.') ||
        lowerName.endsWith('.tmp') ||
        lowerName.endsWith('.part') ||
        lowerName === 'thumbs.db' ||
        lowerName === 'desktop.ini' ||
        lowerName === 'autorun.inf' ||
        lowerName === 'dicomdir' ||
        lowerName.startsWith('index') // Skip Orthanc SQLite index files
      ) {
        continue;
      }

      const fullPath = path.join(currentDir, name);

      if (entry.isDirectory()) {
        if (depth < MAX_SCAN_DEPTH) {
          let dirMtime = 0;
          try {
            dirMtime = fs.statSync(fullPath).mtimeMs;
          } catch {}
          subDirs.push({ fullPath, mtimeMs: dirMtime });
        }
        continue;
      }

      if (!entry.isFile()) continue;

      const ext = path.extname(name).toLowerCase();
      const isStandardMedia = Boolean(VIDEO_EXT_MIME[ext] || IMAGE_EXT_MIME[ext]);
      const isExplicitDicom = DICOM_EXTS.includes(ext);
      // Accept ANY extensionless file (even short names like "DICOM" or "0001")
      // AND numeric/OID dotted names (e.g. "1.2.840.113619.2.55.3.12345"), skipping known non-media extensions.
      const isPotentialDicom = !isStandardMedia && !isExplicitDicom && (!ext || !SKIP_NON_MEDIA_EXTS.has(ext));

      if (!isStandardMedia && !isExplicitDicom && !isPotentialDicom) {
        continue;
      }

      try {
        const stat = fs.statSync(fullPath);
        if (!stat.isFile() || stat.size <= 0) continue;
        // Skip tiny non-media text/metadata stubs (< 256 bytes)
        if (isPotentialDicom && stat.size < 256) continue;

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

    // Visit newest modified folders first so fresh exports are never starved by old patient archives
    if (subDirs.length > 1) {
      subDirs.sort((a, b) => b.mtimeMs - a.mtimeMs);
    }
    for (const sub of subDirs) {
      if (out.length >= MAX_CANDIDATES || visitedCounter.dirs >= MAX_DIRS_VISITED) break;
      this.collectCandidatesRecursive(rootDir, sub.fullPath, depth + 1, out, visitedCounter);
    }
  }

  private static extractParentFolderHint(relPath: string): string | undefined {
    const parts = relPath.split('/').filter(Boolean);
    if (parts.length <= 1) return undefined;
    // Walk upward from immediate parent to find a meaningful folder label (skipping generic "DICOM" folders)
    for (let i = parts.length - 2; i >= 0; i--) {
      const seg = parts[i].trim();
      if (seg && seg.toLowerCase() !== 'dicom') {
        return seg.slice(0, 32);
      }
    }
    return parts[parts.length - 2]?.slice(0, 32);
  }

  private static buildUniqueDisplayName(
    cleanBase: string,
    ext: string,
    relPath: string,
    usedNames: Set<string>,
    parentFolder?: string
  ): string {
    const shortHash = crypto.createHash('sha1').update(relPath).digest('hex').slice(0, 5);
    const isGeneric = GENERIC_BASE_RE.test(cleanBase);
    let candidate = `${cleanBase}${ext}`;

    if (isGeneric || usedNames.has(candidate.toLowerCase())) {
      const safeParent = (parentFolder || '')
        .replace(/[^\w\u0600-\u06FF-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 20);
      candidate = safeParent
        ? `${safeParent}_${cleanBase}_${shortHash}${ext}`
        : `${cleanBase}_${shortHash}${ext}`;
    }

    usedNames.add(candidate.toLowerCase());
    return candidate;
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

    this.collectCandidatesRecursive(
      this.watchFolder,
      this.watchFolder,
      0,
      candidates,
      { dirs: 0 }
    );
    candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);

    const topCandidates = candidates.slice(0, MAX_GALLERY_FILES * 2);
    const cacheRoot = this.getDicomCacheDir();
    const items: SonarWatchFile[] = [];
    const usedNames = new Set<string>();

    for (const c of topCandidates) {
      if (items.length >= MAX_GALLERY_FILES) break;

      const videoMeta = VIDEO_EXT_MIME[c.ext];
      const imageMime = IMAGE_EXT_MIME[c.ext];
      const parentFolder = this.extractParentFolderHint(c.relPath);

      if (videoMeta || imageMime) {
        const cleanBase = c.ext ? c.baseName.slice(0, -c.ext.length) : c.baseName;
        const uniqueName = this.buildUniqueDisplayName(
          cleanBase || 'sonar',
          c.ext,
          c.relPath,
          usedNames,
          parentFolder
        );
        this.relPathMap.set(c.relPath, c.relPath);
        this.relPathMap.set(uniqueName, c.relPath);

        const encodedPath = c.relPath
          .split('/')
          .map((seg) => encodeURIComponent(seg))
          .join('/');

        items.push({
          name: uniqueName,
          relPath: c.relPath,
          parentFolder,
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

      // Check DICOM (.dcm, .dsm, .dicom, .ima, extensionless "DICOM"/"0001", or OID dotted names)
      if (!isDicomFileQuick(c.fullPath)) {
        continue;
      }

      const converted = DicomConverter.convertToCache(c.fullPath, cacheRoot);
      if (!converted) {
        continue;
      }

      this.relPathMap.set(c.relPath, c.relPath);

      const vParam = Math.floor(c.mtimeMs);
      const streamUrl = `sonar-local://dicom-cache/${converted.outputRelPath}?v=${vParam}`;
      const cineFrameUrls = converted.isDicomCine
        ? (converted.frameRelPaths || []).map(
            (rel) => `sonar-local://dicom-cache/${rel}?v=${vParam}`
          )
        : undefined;

      const cleanBase =
        c.ext && DICOM_EXTS.includes(c.ext)
          ? c.baseName.slice(0, -c.ext.length)
          : c.baseName;
      const friendlyName = this.buildUniqueDisplayName(
        cleanBase || 'DICOM',
        converted.ext,
        c.relPath,
        usedNames,
        parentFolder
      );
      this.relPathMap.set(friendlyName, c.relPath);

      items.push({
        name: friendlyName,
        relPath: c.relPath,
        parentFolder,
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

  /**
   * Prunes empty (or leftover index-only like DICOMDIR/Thumbs.db) subdirectories
   * strictly inside watchFolder without ever touching watchFolder itself.
   */
  private static pruneEmptyParentDirs(startDir: string, rootDir: string): number {
    let removedDirs = 0;
    const resolvedRoot = path.resolve(rootDir);
    let current = path.resolve(startDir);

    while (current.startsWith(resolvedRoot + path.sep) && current !== resolvedRoot) {
      try {
        const entries = fs.readdirSync(current, { withFileTypes: true });
        const hasRealContent = entries.some(
          (e) => e.isDirectory() || !LEFTOVER_INDEX_NAMES.has(e.name.toLowerCase())
        );
        if (hasRealContent) break;

        for (const e of entries) {
          try {
            fs.unlinkSync(path.join(current, e.name));
          } catch {}
        }
        fs.rmdirSync(current);
        removedDirs += 1;
        current = path.dirname(current);
      } catch {
        break;
      }
    }
    return removedDirs;
  }

  /**
   * Safely deletes specific already-attached files from the Sharing folder
   * and cleans up any empty nested parent directories they left behind.
   */
  static deleteFiles(fileKeys: string[]): {
    deletedCount: number;
    deletedFolders: number;
    state: SonarWatchState;
  } {
    if (!this.watchFolder || !fs.existsSync(this.watchFolder)) {
      return { deletedCount: 0, deletedFolders: 0, state: this.getState() };
    }

    const resolvedRoot = path.resolve(this.watchFolder);
    let deletedCount = 0;
    let deletedFolders = 0;
    const uniquePaths = new Set<string>();

    for (const key of fileKeys || []) {
      const fullPath = this.resolveSafeFilePath(key);
      if (fullPath && fullPath.startsWith(resolvedRoot + path.sep)) {
        uniquePaths.add(fullPath);
      }
    }

    for (const fullPath of uniquePaths) {
      try {
        if (fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
          deletedCount += 1;
          deletedFolders += this.pruneEmptyParentDirs(path.dirname(fullPath), resolvedRoot);
        }
      } catch {
        // Ignore locked files
      }
    }

    const nextState = this.refreshAndList();
    this.broadcast('sonar:files-updated', nextState);
    return { deletedCount, deletedFolders, state: nextState };
  }

  /**
   * Safely cleans files older than `olderThanDays` inside the Sharing folder
   * (pass 0 to clear all files after explicit user confirmation), then prunes empty folders.
   */
  static cleanupOldFiles(olderThanDays: number): {
    deletedCount: number;
    deletedFolders: number;
    state: SonarWatchState;
  } {
    if (!this.watchFolder || !fs.existsSync(this.watchFolder)) {
      return { deletedCount: 0, deletedFolders: 0, state: this.getState() };
    }

    const resolvedRoot = path.resolve(this.watchFolder);
    const cutoffMs = olderThanDays > 0 ? Date.now() - olderThanDays * 24 * 60 * 60 * 1000 : Infinity;
    let deletedCount = 0;
    let deletedFolders = 0;

    const walkAndClean = (dir: string, depth: number) => {
      if (depth > MAX_SCAN_DEPTH) return;
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }

      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walkAndClean(fullPath, depth + 1);
          deletedFolders += this.pruneEmptyParentDirs(fullPath, resolvedRoot);
        } else if (entry.isFile()) {
          try {
            const st = fs.statSync(fullPath);
            if (st.mtimeMs <= cutoffMs) {
              fs.unlinkSync(fullPath);
              deletedCount += 1;
            }
          } catch {}
        }
      }
    };

    walkAndClean(resolvedRoot, 0);
    const nextState = this.refreshAndList();
    this.broadcast('sonar:files-updated', nextState);
    return { deletedCount, deletedFolders, state: nextState };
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
