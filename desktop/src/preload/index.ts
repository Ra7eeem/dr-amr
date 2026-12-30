import { contextBridge, ipcRenderer } from 'electron';

export interface IElectronAPI {
  getAppMode: () => Promise<'server' | 'client' | 'unconfigured'>;
  getServerStatus: () => Promise<any>;
  getAppVersion: () => Promise<string>;
  getLanIps: () => Promise<Array<{ name: string; ip: string }>>;
  testServerConnection: (ip: string, port: number) => Promise<{ success: boolean; latency?: number; error?: string }>;
  goToLogin: () => Promise<void>;
  startApp: () => Promise<void>;
  openSetup: () => Promise<void>;
  openNewWindow: (urlOrPath: string, windowTitle?: string) => Promise<boolean>;
  closeIfSecondaryWindow: () => Promise<boolean>;
  saveConfig: (config: { mode: 'server' | 'client'; serverIp?: string; serverPort?: number }) => Promise<any>;
  printPrescription: (htmlContent: string) => Promise<boolean>;
  printReceipt: (htmlContent: string) => Promise<boolean>;
  printCurrentWindow: (options?: { duplexMode?: 'simplex' | 'longEdge' | 'shortEdge' }) => Promise<boolean>;
  exportCurrentWindowPdf: (options?: {
    defaultFileName?: string;
    landscape?: boolean;
    autoSave?: boolean;
    openFolder?: boolean;
  }) => Promise<{
    success: boolean;
    canceled?: boolean;
    filePath?: string;
    fileName?: string;
    sizeBytes?: number;
    copiedToClipboard?: boolean;
    error?: string;
  }>;
  pdfCopyFileToClipboard: (filePath: string) => Promise<{ success: boolean }>;
  pdfOpenFile: (filePath: string) => Promise<{ success: boolean; error?: string }>;
  pdfShowInFolder: (filePath: string) => Promise<{ success: boolean; error?: string }>;
  pdfSaveCopyAs: (
    sourceFilePath: string,
    defaultFileName?: string
  ) => Promise<{ success: boolean; canceled?: boolean; filePath?: string; error?: string }>;
  pdfShareExternal: (options: {
    channel: 'whatsapp' | 'telegram';
    filePath: string;
    phone?: string;
    message?: string;
  }) => Promise<{ success: boolean; copiedToClipboard?: boolean; error?: string }>;
  triggerBackup: () => Promise<any>;
  restoreBackup: (filePath: string) => Promise<any>;
  selectBackupFile: () => Promise<string | null>;
  getMachineId: () => Promise<string>;
  checkLicense: () => Promise<any>;
  activateLicense: (key: string) => Promise<any>;
  checkForUpdates: () => Promise<any>;
  installUpdateNow: () => Promise<void>;
  onUpdateAvailable: (callback: (info: any) => void) => () => void;
  onUpdateNotAvailable: (callback: (info: any) => void) => () => void;
  onUpdateError: (callback: (message: string) => void) => () => void;
  onUpdateProgress: (callback: (pct: number) => void) => () => void;
  onUpdateDownloaded: (callback: (info: any) => void) => () => void;
  // Ultrasound / Sonar Live Folder Integration
  sonarGetState: () => Promise<any>;
  sonarListFiles: () => Promise<any>;
  sonarSelectFolder: () => Promise<{ canceled: boolean; state: any }>;
  sonarSetFolder: (folderPath: string | null) => Promise<any>;
  sonarSetAutoAttach: (enabled: boolean) => Promise<any>;
  sonarOpenFolder: () => Promise<boolean>;
  sonarOpenFileExternal: (fileName: string) => Promise<boolean>;
  sonarDeleteFiles: (fileKeys: string[]) => Promise<{ deletedCount: number; deletedFolders: number; state: any }>;
  sonarCleanupOld: (olderThanDays: number) => Promise<{ deletedCount: number; deletedFolders: number; state: any }>;
  onSonarFileDetected: (callback: (file: any) => void) => () => void;
  onSonarFilesUpdated: (callback: (state: any) => void) => () => void;
}

contextBridge.exposeInMainWorld('electronAPI', {
  getAppMode: () => ipcRenderer.invoke('app:get-mode'),
  getServerStatus: () => ipcRenderer.invoke('app:get-status'),
  getAppVersion: () => ipcRenderer.invoke('app:get-version'),
  getLanIps: () => ipcRenderer.invoke('app:get-lan-ips'),
  testServerConnection: (ip: string, port: number) => ipcRenderer.invoke('app:test-connection', ip, port),
  goToLogin: () => ipcRenderer.invoke('app:go-to-login'),
  startApp: () => ipcRenderer.invoke('app:start-app'),
  openSetup: () => ipcRenderer.invoke('app:open-setup'),
  openNewWindow: (urlOrPath: string, windowTitle?: string) => ipcRenderer.invoke('app:open-new-window', urlOrPath, windowTitle),
  closeIfSecondaryWindow: () => ipcRenderer.invoke('app:close-if-secondary-window'),
  saveConfig: (config: any) => ipcRenderer.invoke('app:save-config', config),
  printPrescription: (html: string) => ipcRenderer.invoke('print:prescription', html),
  printReceipt: (html: string) => ipcRenderer.invoke('print:receipt', html),
  printCurrentWindow: (options?: { duplexMode?: 'simplex' | 'longEdge' | 'shortEdge' }) =>
    ipcRenderer.invoke('print:current-window', options),
  exportCurrentWindowPdf: (options?: {
    defaultFileName?: string;
    landscape?: boolean;
    autoSave?: boolean;
    openFolder?: boolean;
  }) => ipcRenderer.invoke('export:current-window-pdf', options),
  pdfCopyFileToClipboard: (filePath: string) =>
    ipcRenderer.invoke('pdf:copy-file-to-clipboard', filePath),
  pdfOpenFile: (filePath: string) => ipcRenderer.invoke('pdf:open-file', filePath),
  pdfShowInFolder: (filePath: string) => ipcRenderer.invoke('pdf:show-in-folder', filePath),
  pdfSaveCopyAs: (sourceFilePath: string, defaultFileName?: string) =>
    ipcRenderer.invoke('pdf:save-copy-as', sourceFilePath, defaultFileName),
  pdfShareExternal: (options: {
    channel: 'whatsapp' | 'telegram';
    filePath: string;
    phone?: string;
    message?: string;
  }) => ipcRenderer.invoke('pdf:share-external', options),
  triggerBackup: () => ipcRenderer.invoke('backup:trigger'),
  restoreBackup: (filePath: string) => ipcRenderer.invoke('backup:restore', filePath),
  selectBackupFile: () => ipcRenderer.invoke('dialog:select-backup-file'),
  getMachineId: () => ipcRenderer.invoke('license:get-machine-id'),
  checkLicense: () => ipcRenderer.invoke('license:check'),
  activateLicense: (key: string) => ipcRenderer.invoke('license:activate', key),
  checkForUpdates: () => ipcRenderer.invoke('app:check-for-updates'),
  installUpdateNow: () => ipcRenderer.invoke('app:install-update-now'),
  onUpdateAvailable: (callback: (info: any) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, info: any) => callback(info);
    ipcRenderer.on('app:update-available', listener);
    return () => ipcRenderer.removeListener('app:update-available', listener);
  },
  onUpdateNotAvailable: (callback: (info: any) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, info: any) => callback(info);
    ipcRenderer.on('app:update-not-available', listener);
    return () => ipcRenderer.removeListener('app:update-not-available', listener);
  },
  onUpdateError: (callback: (message: string) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, message: string) => callback(message);
    ipcRenderer.on('app:update-error', listener);
    return () => ipcRenderer.removeListener('app:update-error', listener);
  },
  onUpdateProgress: (callback: (pct: number) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, pct: number) => callback(pct);
    ipcRenderer.on('app:update-progress', listener);
    return () => ipcRenderer.removeListener('app:update-progress', listener);
  },
  onUpdateDownloaded: (callback: (info: any) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, info: any) => callback(info);
    ipcRenderer.on('app:update-downloaded', listener);
    return () => ipcRenderer.removeListener('app:update-downloaded', listener);
  },
  sonarGetState: () => ipcRenderer.invoke('sonar:get-state'),
  sonarListFiles: () => ipcRenderer.invoke('sonar:list-files'),
  sonarSelectFolder: () => ipcRenderer.invoke('sonar:select-folder'),
  sonarSetFolder: (folderPath: string | null) => ipcRenderer.invoke('sonar:set-folder', folderPath),
  sonarSetAutoAttach: (enabled: boolean) => ipcRenderer.invoke('sonar:set-auto-attach', enabled),
  sonarOpenFolder: () => ipcRenderer.invoke('sonar:open-folder'),
  sonarOpenFileExternal: (fileName: string) => ipcRenderer.invoke('sonar:open-file-external', fileName),
  sonarDeleteFiles: (fileKeys: string[]) => ipcRenderer.invoke('sonar:delete-files', fileKeys),
  sonarCleanupOld: (olderThanDays: number) => ipcRenderer.invoke('sonar:cleanup-old', olderThanDays),
  onSonarFileDetected: (callback: (file: any) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, file: any) => callback(file);
    ipcRenderer.on('sonar:file-detected', listener);
    return () => {
      ipcRenderer.removeListener('sonar:file-detected', listener);
    };
  },
  onSonarFilesUpdated: (callback: (state: any) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, state: any) => callback(state);
    ipcRenderer.on('sonar:files-updated', listener);
    return () => {
      ipcRenderer.removeListener('sonar:files-updated', listener);
    };
  },
});
