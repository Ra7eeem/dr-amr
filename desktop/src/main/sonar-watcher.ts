import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { BrowserWindow, protocol } from 'electron';

export interface SonarWatchFile {
  name: string;
  kind: 'video' | 'image';
  ext: string;
  mimeType: string;
  size: number;
  mtimeMs: number;
  streamUrl: string;
  isChromiumPlayable: boolean;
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

const ALL_SUPPORTED_EXTS = [...Object.keys(VIDEO_EXT_MIME), ...Object.keys(IMAGE_EXT_MIME)];

interface FileSnapshot {
  size: number;
  mtimeMs: number;
  stableTicks: number;
  announced: boolean;
}

/**
 * Watches a configured Ultrasound / Sonar export folder in real time on Windows.
 * Uses fs.watch + a 2-second fallback scan (so network shares and capture cards
 * never miss events) and waits until file size stabilizes before broadcasting
 * newly saved videos/snapshots to all open Electron windows.
 */
export class SonarWatcher {
  private static watchFolder: string | null = null;
  private static fsWatcher: fs.FSWatcher | null = null;
  private static pollTimer: NodeJS.Timeout | null = null;
  private static debounceTimer: NodeJS.Timeout | null = null;
  private static snapshots = new Map<string, FileSnapshot>();
  private static isInitialScanDone = false;
  private static protocolRegistered = false;
  private static autoAttachEnabled = true;
  private static activeTargetWebContentsId: number | null = null;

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
   * Streams files strictly from the configured watch folder with full HTTP Range (206) support.
   */
  static registerProtocolHandler() {
    if (this.protocolRegistered) return;
    this.protocolRegistered = true;

    protocol.handle('sonar-local', async (request) => {
      try {
        if (!this.watchFolder) {
          return new Response('Sonar watch folder not configured', { status: 404 });
        }

        const parsed = new URL(request.url);
        const rawPath = decodeURIComponent(parsed.pathname || '').replace(/^\/+/, '');
        const safeName = path.basename(rawPath);
        if (!safeName || safeName === '.' || safeName === '..') {
          return new Response('Invalid file name', { status: 400 });
        }

        const resolvedRoot = path.resolve(this.watchFolder);
        const fullPath = path.resolve(resolvedRoot, safeName);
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

        const ext = path.extname(safeName).toLowerCase();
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
    const safeName = path.basename(fileName || '');
    if (!safeName || safeName === '.' || safeName === '..') return null;
    const resolvedRoot = path.resolve(this.watchFolder);
    const fullPath = path.resolve(resolvedRoot, safeName);
    if (!fullPath.startsWith(resolvedRoot + path.sep)) return null;
    if (!fs.existsSync(fullPath)) return null;
    return fullPath;
  }

  static start(folderPath?: string | null): SonarWatchState {
    this.stop();

    const cleanPath = folderPath ? path.resolve(folderPath.trim()) : null;
    this.watchFolder = cleanPath;
    this.snapshots.clear();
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
      this.fsWatcher = fs.watch(cleanPath, { persistent: false }, () => {
        this.scheduleScan(350);
      });
      this.fsWatcher.on('error', () => {
        // Fallback polling continues smoothly even if fs.watch drops on a network share
      });
    } catch {
      // Fallback polling handles folders where fs.watch is unavailable
    }

    // Periodic 4s fallback scan (fs.watch already handles instant local events; skips when minimized)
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

  private static buildFileList(): SonarWatchFile[] {
    if (!this.watchFolder || !fs.existsSync(this.watchFolder)) return [];
    let entries: string[] = [];
    try {
      entries = fs.readdirSync(this.watchFolder);
    } catch {
      return [];
    }

    const items: SonarWatchFile[] = [];
    for (const name of entries) {
      if (name.startsWith('.') || name.endsWith('.tmp') || name.endsWith('.part')) continue;
      const ext = path.extname(name).toLowerCase();
      const videoMeta = VIDEO_EXT_MIME[ext];
      const imageMime = IMAGE_EXT_MIME[ext];
      if (!videoMeta && !imageMime) continue;

      const fullPath = path.join(this.watchFolder, name);
      try {
        const stat = fs.statSync(fullPath);
        if (!stat.isFile() || stat.size <= 0) continue;

        items.push({
          name,
          kind: videoMeta ? 'video' : 'image',
          ext,
          mimeType: videoMeta ? videoMeta.mime : imageMime,
          size: stat.size,
          mtimeMs: stat.mtimeMs,
          streamUrl: `sonar-local://media/${encodeURIComponent(name)}?v=${Math.floor(stat.mtimeMs)}`,
          isChromiumPlayable: videoMeta ? videoMeta.chromiumPlayable : true,
        });
      } catch {
        // File might be locked momentarily during ultrasound capture
      }
    }

    items.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return items.slice(0, 60);
  }

  private static scanFiles(isInitial: boolean): SonarWatchFile[] {
    const files = this.buildFileList();
    const currentNames = new Set(files.map((f) => f.name));

    let listChanged = false;
    const newlyReadyFiles: SonarWatchFile[] = [];

    // Remove deleted files from snapshot map
    for (const key of Array.from(this.snapshots.keys())) {
      if (!currentNames.has(key)) {
        this.snapshots.delete(key);
        listChanged = true;
      }
    }

    for (const file of files) {
      const prev = this.snapshots.get(file.name);
      if (isInitial) {
        this.snapshots.set(file.name, {
          size: file.size,
          mtimeMs: file.mtimeMs,
          stableTicks: 2,
          announced: true,
        });
        continue;
      }

      if (!prev) {
        // First time seeing this file: wait one quick re-check to ensure writer finished flushing
        this.snapshots.set(file.name, {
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
