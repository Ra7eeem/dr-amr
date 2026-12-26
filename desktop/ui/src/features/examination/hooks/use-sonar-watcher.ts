'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'sonner';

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
  shouldAutoAttach?: boolean;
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

const EMPTY_STATE: SonarWatchState = {
  folder: null,
  isWatching: false,
  folderExists: false,
  autoAttach: true,
  files: [],
  supportedExtensions: ['.mp4', '.webm', '.mov', '.avi', '.mkv', '.jpg', '.png', '.dcm', '.dsm', '.dicom'],
};

interface UseSonarWatcherOptions {
  onJumpToSonar?: () => void;
  onAutoAttachFile?: (file: SonarWatchFile) => Promise<void> | void;
}

export function useSonarWatcher(options?: UseSonarWatcherOptions) {
  const [isElectronAvailable, setIsElectronAvailable] = useState(false);
  const [state, setState] = useState<SonarWatchState>(EMPTY_STATE);
  const [isLoading, setIsLoading] = useState(false);
  const [newFileNames, setNewFileNames] = useState<string[]>([]);
  const [latestDetectedFile, setLatestDetectedFile] = useState<SonarWatchFile | null>(null);
  const onJumpRef = useRef(options?.onJumpToSonar);
  const onAutoAttachRef = useRef(options?.onAutoAttachFile);
  onJumpRef.current = options?.onJumpToSonar;
  onAutoAttachRef.current = options?.onAutoAttachFile;

  const autoAttachedKeysRef = useRef<Set<string>>(new Set());

  const refreshState = useCallback(async () => {
    const api = typeof window !== 'undefined' ? (window as any).electronAPI : null;
    if (!api?.sonarGetState) return;
    setIsLoading(true);
    try {
      const next: SonarWatchState = api.sonarListFiles
        ? await api.sonarListFiles()
        : await api.sonarGetState();
      if (next) setState(next);
    } catch {
      // ignore IPC errors
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const api = typeof window !== 'undefined' ? (window as any).electronAPI : null;
    if (!api?.sonarGetState) {
      setIsElectronAvailable(false);
      return;
    }

    setIsElectronAvailable(true);
    void refreshState();

    const unsubDetected = api.onSonarFileDetected?.((file: SonarWatchFile) => {
      if (!file?.name) return;
      setLatestDetectedFile(file);
      setNewFileNames((prev) => (prev.includes(file.name) ? prev : [file.name, ...prev].slice(0, 20)));
      setState((prev) => {
        const filtered = prev.files.filter((f) => f.name !== file.name);
        return {
          ...prev,
          isWatching: true,
          folderExists: true,
          files: [file, ...filtered].slice(0, 60),
        };
      });

      // إذا كان الإرفاق التلقائي مفعلاً وهذه هي شاشة الكشف النشطة حالياً، نرفق الفيديو فوراً بزيارة المريض
      const dedupeKey = `${file.name}:${Math.floor(file.mtimeMs)}`;
      if (file.shouldAutoAttach && onAutoAttachRef.current && !autoAttachedKeysRef.current.has(dedupeKey)) {
        autoAttachedKeysRef.current.add(dedupeKey);
        void onAutoAttachRef.current(file);
        return;
      }

      const mediaLabel = file.kind === 'video' ? 'فيديو سونار جديد' : 'صورة سونار جديدة';
      toast.success(`📡 تم استلام ${mediaLabel}: ${file.name}`, {
        duration: 6000,
        action: onJumpRef.current
          ? {
              label: 'مشاهدة الآن',
              onClick: () => onJumpRef.current?.(),
            }
          : undefined,
      });
    });

    const unsubUpdated = api.onSonarFilesUpdated?.((nextState: SonarWatchState) => {
      if (nextState) setState(nextState);
    });

    return () => {
      if (typeof unsubDetected === 'function') unsubDetected();
      if (typeof unsubUpdated === 'function') unsubUpdated();
    };
  }, [refreshState]);

  const selectFolder = useCallback(async () => {
    const api = typeof window !== 'undefined' ? (window as any).electronAPI : null;
    if (!api?.sonarSelectFolder) {
      toast.info('اختيار مجلد المراقبة التلقائية متاح داخل تطبيق الديسكتوب (Electron)');
      return null;
    }
    setIsLoading(true);
    try {
      const res = await api.sonarSelectFolder();
      if (res?.state) {
        setState(res.state);
      }
      if (!res?.canceled && res?.state?.folder) {
        setNewFileNames([]);
        toast.success(`تم ربط ومراقبة مجلد السونار تلقائياً ✓`);
      }
      return res?.state || null;
    } catch {
      toast.error('تعذر اختيار مجلد السونار');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const setAutoAttach = useCallback(async (enabled: boolean) => {
    const api = typeof window !== 'undefined' ? (window as any).electronAPI : null;
    if (!api?.sonarSetAutoAttach) return;
    try {
      const next: SonarWatchState = await api.sonarSetAutoAttach(enabled);
      if (next) setState(next);
      toast.success(
        enabled
          ? 'تم تفعيل الإرفاق التلقائي لفيديوهات السونار بملف المريض ✓'
          : 'تم إيقاف الإرفاق التلقائي (عرض فقط لحين اختيار إرفاق)'
      );
    } catch {}
  }, []);

  const openFolderInExplorer = useCallback(async () => {
    const api = typeof window !== 'undefined' ? (window as any).electronAPI : null;
    if (!api?.sonarOpenFolder) return;
    const ok = await api.sonarOpenFolder();
    if (!ok) {
      toast.error('المجلد غير موجود أو لم يتم اختياره بعد');
    }
  }, []);

  const openFileExternally = useCallback(async (fileName: string) => {
    const api = typeof window !== 'undefined' ? (window as any).electronAPI : null;
    if (!api?.sonarOpenFileExternal) return;
    const ok = await api.sonarOpenFileExternal(fileName);
    if (!ok) {
      toast.error('تعذر فتح الملف في المشغل الخارجي');
    }
  }, []);

  const markSeen = useCallback((fileName?: string) => {
    if (!fileName) {
      setNewFileNames([]);
    } else {
      setNewFileNames((prev) => prev.filter((n) => n !== fileName));
    }
  }, []);

  return {
    isElectronAvailable,
    state,
    isLoading,
    newFileNames,
    latestDetectedFile,
    refreshState,
    selectFolder,
    setAutoAttach,
    openFolderInExplorer,
    openFileExternally,
    markSeen,
  };
}
