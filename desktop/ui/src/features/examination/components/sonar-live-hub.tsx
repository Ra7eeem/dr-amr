'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Video,
  Image as ImageIcon,
  FolderOpen,
  RefreshCw,
  Paperclip,
  CheckCircle2,
  Trash2,
  Maximize2,
  X,
  ExternalLink,
  Upload,
  Radio,
  Play,
  FolderSearch,
  ChevronDown,
  Images,
} from 'lucide-react';
import { toast } from 'sonner';
import { getClinicTodayDate } from '@/shared/utils/clinic-date';
import { SonarMediaAttachment } from '../types/ent-examination.types';
import { SonarWatchFile, SonarWatchState } from '../hooks/use-sonar-watcher';
import { DicomCinePlayer } from './dicom-cine-player';
import { SonarSharingGalleryModal } from './sonar-sharing-gallery-modal';
import {
  encodeFrameUrlsToWebmBlob,
  compressImageBlobToJpegIfNeeded,
  isDicomBrowserFile,
  convertBrowserDicomFile,
} from '../utils/dicom-browser-utils';

interface SonarLiveHubProps {
  attachedMedia: SonarMediaAttachment[];
  visitDate?: string;
  patientName?: string;
  selectedVideoKey?: string | null;
  videoSummaries?: Record<string, string>;
  onSelectVideo?: (
    info: { key: string; title: string; subtitle?: string; attachedId?: string } | null
  ) => void;
  onChangeAttached: (next: SonarMediaAttachment[]) => void;
  onAfterAttach?: () => void;
  isElectronAvailable: boolean;
  watchState: SonarWatchState;
  isWatcherLoading: boolean;
  newFileNames: string[];
  latestDetectedFile: SonarWatchFile | null;
  onSelectFolder: () => Promise<any>;
  onToggleAutoAttach: (enabled: boolean) => Promise<void>;
  onRefreshWatcher: () => Promise<void>;
  onOpenFolder: () => Promise<void>;
  onOpenExternal: (fileName: string) => Promise<void>;
  onDeleteSharingFiles?: (
    fileKeys: string[]
  ) => Promise<{ deletedCount: number; deletedFolders: number; state: SonarWatchState } | null>;
  onCleanupOldSharing?: (
    olderThanDays: number
  ) => Promise<{ deletedCount: number; deletedFolders: number; state: SonarWatchState } | null>;
  onMarkSeen: (fileName?: string) => void;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTime(ts?: number | string): string {
  if (!ts) return '';
  try {
    const d = typeof ts === 'number' ? new Date(ts) : new Date(ts);
    return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const SonarLiveHub = React.memo(function SonarLiveHub({
  attachedMedia,
  visitDate,
  patientName,
  selectedVideoKey,
  videoSummaries,
  onSelectVideo,
  onChangeAttached,
  onAfterAttach,
  isElectronAvailable,
  watchState,
  isWatcherLoading,
  newFileNames,
  latestDetectedFile,
  onSelectFolder,
  onToggleAutoAttach,
  onRefreshWatcher,
  onOpenFolder,
  onOpenExternal,
  onDeleteSharingFiles,
  onCleanupOldSharing,
  onMarkSeen,
}: SonarLiveHubProps) {
  const [selectedLiveFile, setSelectedLiveFile] = useState<SonarWatchFile | null>(null);
  const [showLiveFeed, setShowLiveFeed] = useState(false);
  const [showGalleryModal, setShowGalleryModal] = useState(false);
  const [isAttachingName, setIsAttachingName] = useState<string | null>(null);
  const [isUploadingManual, setIsUploadingManual] = useState(false);
  const [previewModal, setPreviewModal] = useState<{
    title: string;
    url: string;
    kind: 'video' | 'image';
    liveFileName?: string;
  } | null>(null);

  const manualInputRef = useRef<HTMLInputElement>(null);
  const onSelectVideoRef = useRef(onSelectVideo);
  onSelectVideoRef.current = onSelectVideo;

  const effectiveVisitDateForEffect =
    String(visitDate || '').trim().slice(0, 10) || getClinicTodayDate();
  const cleanPatientForEffect = String(patientName || '').trim();

  // إظهار قائمة ملفات الفولدر تلقائياً فقط عند وصول فيديو جديد غير مُرفق تلقائياً
  useEffect(() => {
    if (latestDetectedFile) {
      setSelectedLiveFile(latestDetectedFile);
      onSelectVideoRef.current?.({
        key: latestDetectedFile.name,
        title: cleanPatientForEffect
          ? `${cleanPatientForEffect} - ${effectiveVisitDateForEffect}${latestDetectedFile.ext || ''}`
          : latestDetectedFile.name,
        subtitle: formatTime(latestDetectedFile.mtimeMs),
      });
      if (!watchState.autoAttach) {
        setShowLiveFeed(true);
      }
    }
  }, [latestDetectedFile, watchState.autoAttach, cleanPatientForEffect, effectiveVisitDateForEffect]);

  useEffect(() => {
    if (!selectedLiveFile && watchState.files.length > 0) {
      const firstFile = watchState.files[0];
      setSelectedLiveFile(firstFile);
      if (!selectedVideoKey) {
        onSelectVideoRef.current?.({
          key: firstFile.name,
          title: cleanPatientForEffect
            ? `${cleanPatientForEffect} - ${effectiveVisitDateForEffect}${firstFile.ext || ''}`
            : firstFile.name,
          subtitle: formatTime(firstFile.mtimeMs),
        });
      }
    }
  }, [watchState.files, selectedLiveFile, selectedVideoKey, cleanPatientForEffect, effectiveVisitDateForEffect]);

  useEffect(() => {
    if (!previewModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewModal]);

  const effectiveVisitDate =
    String(visitDate || '').trim().slice(0, 10) || getClinicTodayDate();
  const cleanPatientName = String(patientName || '').trim();

  const buildPatientDatedName = (extWithDot: string, rawFallback: string) =>
    cleanPatientName
      ? `${cleanPatientName} - ${effectiveVisitDate}${extWithDot}`
      : rawFallback;

  const findAttachedForLiveFile = (fileName: string, relPath?: string) =>
    attachedMedia.find(
      (m) =>
        (m.originalFileName || m.fileName) === fileName ||
        (relPath ? (m.originalFileName || '') === relPath : false)
    );

  const attachedKeySet = React.useMemo(() => {
    const s = new Set<string>();
    for (const m of attachedMedia) {
      if (m.originalFileName) s.add(m.originalFileName);
      if (m.fileName) s.add(m.fileName);
    }
    return s;
  }, [attachedMedia]);

  const uploadSingleSonarWatchFile = async (file: SonarWatchFile): Promise<SonarMediaAttachment> => {
    let uploadBlob: Blob;
    let uploadMime = file.mimeType || 'application/octet-stream';
    let uploadName = file.name;
    let uploadExt = file.ext || '';
    let uploadKind: 'video' | 'image' = file.kind;

    if (file.isDicomCine && file.dicomCineFrames && file.dicomCineFrames.length > 1) {
      toast.info('جاري تحويل فيديو السونار (DICOM) إلى فيديو قياسي قابل للتشغيل...', {
        duration: 3000,
      });
      const encoded = await encodeFrameUrlsToWebmBlob(
        file.dicomCineFrames,
        file.dicomCineFps || 15
      );
      uploadBlob = encoded.blob;
      uploadMime = encoded.mimeType;
      uploadExt = encoded.ext;
      uploadKind = encoded.kind;
      uploadName = file.name.replace(/\.[^.]+$/, '') + encoded.ext;
    } else {
      const localResp = await fetch(file.streamUrl);
      if (!localResp.ok) throw new Error('تعذر قراءة الملف من مجلد السونار');
      const rawBlob = await localResp.blob();
      if (uploadKind === 'image') {
        const compressed = await compressImageBlobToJpegIfNeeded(
          rawBlob,
          uploadName,
          uploadMime,
          uploadExt
        );
        uploadBlob = compressed.blob;
        uploadName = compressed.fileName;
        uploadMime = compressed.mimeType;
        uploadExt = compressed.ext;
      } else {
        uploadBlob = rawBlob;
      }
    }

    const res = await fetch('/api/attachments/upload-stream', {
      method: 'POST',
      headers: {
        'x-file-name': encodeURIComponent(uploadName),
        'x-file-category': 'sonar',
        'x-visit-date': effectiveVisitDate,
        ...(cleanPatientName ? { 'x-patient-name': encodeURIComponent(cleanPatientName) } : {}),
        'content-type': uploadMime,
      },
      body: uploadBlob,
    });

    const data = await res.json();
    if (!res.ok || !data?.status || !data?.payload?.attachment) {
      throw new Error(data?.message || 'فشل إرفاق ملف السونار');
    }

    const att = data.payload.attachment;
    const savedVisitDate = att.visitDate || effectiveVisitDate;
    const savedName = att.fileName || buildPatientDatedName(uploadExt, uploadName);
    const existingNote = videoSummaries?.[file.name] || '';
    return {
      id: att.id || `sonar_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fileName: savedName,
      originalFileName: file.name,
      url: att.url,
      mimeType: att.mimeType || uploadMime,
      kind: (att.mimeType || uploadMime).startsWith('video/') ? 'video' : uploadKind,
      fileSize: att.fileSize || uploadBlob.size,
      visitDate: savedVisitDate,
      capturedAt: new Date().toISOString(),
      label: '',
      notes: existingNote,
    };
  };

  const handleAttachLiveFile = async (file: SonarWatchFile) => {
    if (isAttachingName) return;
    setIsAttachingName(file.name);
    try {
      const newItem = await uploadSingleSonarWatchFile(file);
      onChangeAttached([newItem, ...attachedMedia]);
      onSelectVideo?.({
        key: file.name,
        title: newItem.fileName,
        subtitle: newItem.visitDate,
        attachedId: newItem.id,
      });
      onMarkSeen(file.name);
      onAfterAttach?.();
      toast.success(`تم حفظ الملف دائماً باسم "${newItem.fileName}" ✓`);
    } catch (err: any) {
      toast.error(err?.message || 'حدث خطأ أثناء إرفاق ملف السونار');
    } finally {
      setIsAttachingName(null);
    }
  };

  const handleAttachBatchFromGallery = async (
    files: SonarWatchFile[],
    deleteAfterAttach: boolean
  ) => {
    const added: SonarMediaAttachment[] = [];
    const uploadedKeys: string[] = [];

    for (const file of files) {
      try {
        const item = await uploadSingleSonarWatchFile(file);
        added.push(item);
        uploadedKeys.push(file.relPath || file.name);
        onMarkSeen(file.name);
      } catch (err: any) {
        toast.error(err?.message || `فشل حفظ ${file.name}`);
      }
    }

    if (added.length > 0) {
      onChangeAttached([...added, ...attachedMedia]);
      const firstAdded = added[0];
      onSelectVideo?.({
        key: firstAdded.originalFileName || firstAdded.id,
        title: firstAdded.fileName,
        subtitle: firstAdded.visitDate,
        attachedId: firstAdded.id,
      });
      onAfterAttach?.();
      toast.success(
        added.length === 1
          ? `تم حفظ الملف دائماً باسم "${firstAdded.fileName}" ✓`
          : `تم حفظ ${added.length} ملف سونار دائماً باسم المريض ✓`
      );

      if (deleteAfterAttach && onDeleteSharingFiles && uploadedKeys.length > 0) {
        await onDeleteSharingFiles(uploadedKeys);
      }
    }
  };

  const handleManualUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsUploadingManual(true);
    try {
      const added: SonarMediaAttachment[] = [];
      for (const rawFile of Array.from(files)) {
        let uploadBody: Blob = rawFile;
        let uploadName = rawFile.name;
        let uploadMime = rawFile.type || 'application/octet-stream';
        let isVideo =
          rawFile.type.startsWith('video/') ||
          /\.(mp4|webm|mov|avi|mkv|m4v)$/i.test(rawFile.name);
        const dotIdx = rawFile.name.lastIndexOf('.');
        let fileExt = dotIdx >= 0 ? rawFile.name.slice(dotIdx) : '';

        // التحقق التلقائي من ملفات DICOM (.dcm / .dsm / بدون امتداد) وتحويلها لصورة أو فيديو
        if (await isDicomBrowserFile(rawFile)) {
          toast.info(`جاري تحويل ملف DICOM (${rawFile.name}) تلقائياً...`, { duration: 2500 });
          const converted = await convertBrowserDicomFile(rawFile);
          uploadBody = converted.blob;
          uploadName = converted.fileName;
          uploadMime = converted.mimeType;
          fileExt = converted.ext;
          isVideo = converted.kind === 'video';
        }

        if (!isVideo) {
          const compressed = await compressImageBlobToJpegIfNeeded(
            uploadBody,
            uploadName,
            uploadMime,
            fileExt
          );
          uploadBody = compressed.blob;
          uploadName = compressed.fileName;
          uploadMime = compressed.mimeType;
          fileExt = compressed.ext;
        }

        const res = await fetch('/api/attachments/upload-stream', {
          method: 'POST',
          headers: {
            'x-file-name': encodeURIComponent(uploadName),
            'x-file-category': 'sonar',
            'x-visit-date': effectiveVisitDate,
            ...(cleanPatientName ? { 'x-patient-name': encodeURIComponent(cleanPatientName) } : {}),
            'content-type': uploadMime,
          },
          body: uploadBody,
        });
        const data = await res.json();
        if (res.ok && data?.status && data?.payload?.attachment) {
          const att = data.payload.attachment;
          added.push({
            id: att.id || `sonar_${Date.now()}_${added.length}`,
            fileName: att.fileName || buildPatientDatedName(fileExt, uploadName),
            originalFileName: rawFile.name,
            url: att.url,
            mimeType: att.mimeType || uploadMime,
            kind: isVideo ? 'video' : 'image',
            fileSize: att.fileSize || uploadBody.size,
            visitDate: att.visitDate || effectiveVisitDate,
            capturedAt: new Date().toISOString(),
            label: '',
            notes: '',
          });
        } else {
          toast.error(data?.message || `فشل رفع ${rawFile.name}`);
        }
      }
      if (added.length > 0) {
        onChangeAttached([...added, ...attachedMedia]);
        const firstAdded = added[0];
        onSelectVideo?.({
          key: firstAdded.originalFileName || firstAdded.id,
          title: firstAdded.fileName,
          subtitle: firstAdded.visitDate,
          attachedId: firstAdded.id,
        });
        onAfterAttach?.();
        toast.success(`تم حفظ ${added.length} ملف سونار باسم "${firstAdded.fileName}" ✓`);
      }
    } catch (err: any) {
      toast.error(err?.message || 'فشل رفع الملف');
    } finally {
      setIsUploadingManual(false);
      if (manualInputRef.current) manualInputRef.current.value = '';
    }
  };

  const updateAttachedLabel = (id: string, label: string) => {
    onChangeAttached(
      attachedMedia.map((item) => (item.id === id ? { ...item, label } : item))
    );
  };

  const removeAttachedItem = (id: string) => {
    onChangeAttached(attachedMedia.filter((item) => item.id !== id));
  };

  return (
    <div
      dir="rtl"
      className="rounded-2xl border border-cyan-200/80 bg-cyan-50/35 p-3 space-y-3 print:hidden"
    >
      {/* 1. شريط هادئ وبسيط: حالة الفولدر + زر التحديد + تشغيل السحب التلقائي */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-black px-2.5 py-1 rounded-xl border ${
              watchState.isWatching
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-900 border-amber-200'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${watchState.isWatching ? 'text-emerald-600' : 'text-amber-600'}`} />
            <span>
              {watchState.isWatching ? 'مراقبة مجلد السونار نشطة' : 'مجلد السونار غير محدد'}
            </span>
          </span>

          {watchState.folder && (
            <span
              dir="ltr"
              title={watchState.folder}
              className="text-[11px] font-mono font-bold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-lg truncate max-w-[260px]"
            >
              {watchState.folder}
            </span>
          )}

          {isElectronAvailable && (
            <button
              type="button"
              onClick={() => void onToggleAutoAttach(!watchState.autoAttach)}
              className={`inline-flex items-center gap-1.5 text-[11px] font-black px-2.5 py-1 rounded-xl border transition-all cursor-pointer ${
                watchState.autoAttach
                  ? 'bg-cyan-600 text-white border-cyan-700'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
              title="عند التفعيل، أي فيديو أو صورة يتم حفظها في مجلد السونار تضاف تلقائياً لملف المريض المفتوح حالياً"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {watchState.autoAttach ? 'إرفاق تلقائي للمريض: مفعّل ✓' : 'إرفاق تلقائي: متوقف'}
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {isElectronAvailable && (
            <>
              <button
                type="button"
                onClick={() => void onSelectFolder()}
                disabled={isWatcherLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-black transition-all cursor-pointer"
              >
                <FolderSearch className="w-3.5 h-3.5" />
                <span>{watchState.folder ? 'تغيير المجلد' : 'تحديد مجلد السونار'}</span>
              </button>

              {watchState.folder && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowGalleryModal(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black transition-all cursor-pointer shadow-2xs"
                    title="استعراض جميع صور وفيديوهات مجلد الـ Sharing بالمعاينة البصرية وإرفاقها باسم المريض"
                  >
                    <Images className="w-3.5 h-3.5" />
                    <span>معرض الـ Sharing ({watchState.files.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowLiveFeed((v) => !v);
                      if (!showLiveFeed) void onRefreshWatcher();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-cyan-50 text-cyan-900 border border-cyan-200 text-xs font-bold transition-all cursor-pointer"
                  >
                    <span>عرض سريع</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${showLiveFeed ? 'rotate-180' : ''}`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => void onOpenFolder()}
                    title="فتح المجلد في ويندوز"
                    className="p-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
                  </button>
                </>
              )}
            </>
          )}

          <input
            ref={manualInputRef}
            type="file"
            accept="video/*,image/*,.dcm,.dsm,.dicom,.ima,application/dicom"
            multiple
            onChange={handleManualUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => manualInputRef.current?.click()}
            disabled={isUploadingManual}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-bold transition-all cursor-pointer disabled:opacity-60"
          >
            <Upload className={`w-3.5 h-3.5 ${isUploadingManual ? 'animate-bounce' : ''}`} />
            <span>{isUploadingManual ? 'جاري الرفع...' : '+ رفع ملف'}</span>
          </button>
        </div>
      </div>

      {/* 2. الفيديوهات والصور المرفقة فعلياً بهذه الزيارة (تظهر مباشرة للعرض الفوري) */}
      {attachedMedia.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {attachedMedia.map((item) => {
            const itemKey = item.originalFileName || item.id;
            const isSelected = selectedVideoKey === itemKey || selectedVideoKey === item.id;
            const hasSummary = Boolean(
              item.notes?.trim() || videoSummaries?.[itemKey]?.trim()
            );
            const selectThisCard = () =>
              onSelectVideo?.({
                key: itemKey,
                title: item.label || item.fileName,
                subtitle:
                  item.visitDate || String(item.capturedAt || '').slice(0, 10) || effectiveVisitDate,
                attachedId: item.id,
              });
            return (
              <div
                key={item.id}
                onClick={selectThisCard}
                className={`rounded-xl border bg-white overflow-hidden shadow-2xs flex flex-col cursor-pointer transition-all ${
                  isSelected
                    ? 'border-cyan-500 ring-2 ring-cyan-300/70'
                    : 'border-slate-200 hover:border-cyan-300'
                }`}
              >
                <div className="relative bg-black h-40 flex items-center justify-center">
                  {item.kind === 'video' ? (
                    <video
                      src={item.url}
                      controls
                      playsInline
                      preload="metadata"
                      onPlay={selectThisCard}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <img
                      src={item.url}
                      alt={item.label || item.fileName}
                      className="w-full h-full object-contain cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        selectThisCard();
                        setPreviewModal({
                          title: item.label || item.fileName,
                          url: item.url,
                          kind: 'image',
                        });
                      }}
                    />
                  )}
                  <div className="absolute top-2 left-2 flex items-center gap-1">
                    {hasSummary && (
                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-600/90 text-white text-[9.5px] font-black">
                        ملخص ✓
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        selectThisCard();
                        setPreviewModal({
                          title: item.label || item.fileName,
                          url: item.url,
                          kind: item.kind,
                        });
                      }}
                      title="تكبير"
                      className="p-1 rounded-lg bg-black/65 hover:bg-black/85 text-white cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5 text-[11px]">
                    <span className="font-black text-slate-900 truncate" title={item.fileName}>
                      {item.fileName}
                    </span>
                    <span
                      dir="ltr"
                      className="font-mono font-black text-cyan-800 bg-cyan-50 border border-cyan-200 px-1.5 py-0.5 rounded-md text-[10px] shrink-0"
                    >
                      {item.visitDate || String(item.capturedAt || '').slice(0, 10) || effectiveVisitDate}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <label className="flex-1 min-w-0 flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 focus-within:border-cyan-500">
                      <span className="text-[10px] font-black text-slate-500 shrink-0">وصف اللقطة:</span>
                      <input
                        type="text"
                        value={item.label || ''}
                        onChange={(e) => updateAttachedLabel(item.id, e.target.value)}
                        onFocus={selectThisCard}
                        placeholder="مثال: Rt Kidney..."
                        className="flex-1 min-w-0 text-xs font-bold text-slate-800 bg-transparent focus:outline-none"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => removeAttachedItem(item.id)}
                      title="حذف من الزيارة"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. درج ملفات مجلد السونار (مخفي عند عدم الحاجة لتقليل الزحمة ويفتح بضغطة) */}
      {isElectronAvailable && watchState.folder && showLiveFeed && (
        <div className="rounded-xl border border-cyan-200 bg-white p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-800">
              ملفات مجلد السونار الحالية ({watchState.files.length})
            </span>
            <button
              type="button"
              onClick={() => void onRefreshWatcher()}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-700 hover:underline cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${isWatcherLoading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
          </div>

          {watchState.files.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-3">
              المجلد فارغ حالياً — أي فيديو يُحفظ فيه سيُضاف هنا تلقائياً.
            </p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
              {selectedLiveFile && (() => {
                const attachedMatch = findAttachedForLiveFile(selectedLiveFile.name, selectedLiveFile.relPath);
                const previewTitle =
                  attachedMatch?.fileName ||
                  buildPatientDatedName(selectedLiveFile.ext || '', selectedLiveFile.name);
                return (
                  <div className="lg:col-span-7 rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
                    <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-900 text-white text-xs">
                      <span className="font-black truncate" title={selectedLiveFile.name}>
                        {previewTitle}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void onOpenExternal(selectedLiveFile.name)}
                          title="فتح في مشغل ويندوز"
                          className="p-1 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleAttachLiveFile(selectedLiveFile)}
                          disabled={isAttachingName === selectedLiveFile.name}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-[11px] cursor-pointer"
                        >
                          {attachedMatch ? 'مرفق ✓' : 'إرفاق بالزيارة'}
                        </button>
                      </div>
                    </div>
                    <div className="bg-black flex items-center justify-center max-h-72">
                      {selectedLiveFile.isDicomCine &&
                      selectedLiveFile.dicomCineFrames &&
                      selectedLiveFile.dicomCineFrames.length > 1 ? (
                        <DicomCinePlayer
                          key={selectedLiveFile.streamUrl}
                          frames={selectedLiveFile.dicomCineFrames}
                          fps={selectedLiveFile.dicomCineFps || 15}
                          title={previewTitle}
                          maxHeightClass="max-h-60"
                        />
                      ) : selectedLiveFile.kind === 'video' ? (
                        selectedLiveFile.isChromiumPlayable ? (
                          <video
                            key={selectedLiveFile.streamUrl}
                            src={selectedLiveFile.streamUrl}
                            controls
                            playsInline
                            preload="metadata"
                            className="w-full max-h-60 object-contain"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => void onOpenExternal(selectedLiveFile.name)}
                            className="my-8 px-3 py-2 rounded-xl bg-cyan-600 text-white text-xs font-bold cursor-pointer"
                          >
                            تشغيل ({selectedLiveFile.ext}) في مشغل ويندوز
                          </button>
                        )
                      ) : (
                        <img
                          src={selectedLiveFile.streamUrl}
                          alt={previewTitle}
                          className="w-full max-h-60 object-contain"
                        />
                      )}
                    </div>
                  </div>
                );
              })()}

              <div className="lg:col-span-5 max-h-64 overflow-y-auto space-y-1.5 pe-1">
                {watchState.files.map((file) => {
                  const attachedMatch = findAttachedForLiveFile(file.name, file.relPath);
                  const isAttached = Boolean(attachedMatch);
                  const isNew = newFileNames.includes(file.name);
                  const hasSummary = Boolean(
                    attachedMatch?.notes?.trim() || videoSummaries?.[file.name]?.trim()
                  );
                  const listTitle =
                    attachedMatch?.fileName ||
                    buildPatientDatedName(file.ext || '', file.name);
                  return (
                    <div
                      key={file.relPath || file.name}
                      onClick={() => {
                        setSelectedLiveFile(file);
                        onSelectVideo?.({
                          key: file.name,
                          title: listTitle,
                          subtitle: formatTime(file.mtimeMs),
                          attachedId: attachedMatch?.id,
                        });
                        if (isNew) onMarkSeen(file.name);
                      }}
                      className={`flex items-center justify-between gap-2 p-1.5 rounded-xl border text-xs cursor-pointer ${
                        selectedLiveFile?.name === file.name || selectedVideoKey === file.name
                          ? 'bg-cyan-50 border-cyan-400'
                          : 'bg-slate-50/70 border-slate-200 hover:border-cyan-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-slate-900 overflow-hidden shrink-0 flex items-center justify-center border border-slate-200">
                          {file.kind === 'video' && !file.isDicomCine ? (
                            <Play className="w-4 h-4 text-cyan-400" />
                          ) : (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={file.streamUrl}
                              alt={file.name}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="font-black truncate max-w-[140px]" title={file.name}>
                              {listTitle}
                            </span>
                            {file.isDicom && (
                              <span className="px-1 py-0.2 rounded bg-cyan-100 text-cyan-800 text-[9px] font-mono font-black shrink-0">
                                DICOM
                              </span>
                            )}
                            {hasSummary && (
                              <span className="px-1 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[9px] font-black shrink-0">
                                ملخص ✓
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {formatTime(file.mtimeMs)} • {formatBytes(file.size)}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleAttachLiveFile(file);
                        }}
                        disabled={isAttachingName === file.name}
                        className={`px-2 py-1 rounded-lg text-[10px] font-black shrink-0 cursor-pointer ${
                          isAttached
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-cyan-600 text-white hover:bg-cyan-700'
                        }`}
                      >
                        {isAttached ? 'مرفق ✓' : 'إرفاق'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. نافذة التكبير */}
      {previewModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewModal(null)}
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl rounded-2xl overflow-hidden bg-slate-950 border border-slate-700 shadow-2xl flex flex-col max-h-[92vh]"
          >
            <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 border-b border-slate-800 text-white">
              <span className="text-sm font-black truncate">{previewModal.title}</span>
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 bg-black flex items-center justify-center p-2 overflow-hidden">
              {previewModal.kind === 'video' ? (
                <video
                  src={previewModal.url}
                  controls
                  autoPlay
                  playsInline
                  className="max-w-full max-h-[80vh] object-contain"
                />
              ) : (
                <img
                  src={previewModal.url}
                  alt={previewModal.title}
                  className="max-w-full max-h-[80vh] object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
      {/* 5. معرض الـ Sharing البصري مع التنظيف الآمن */}
      {isElectronAvailable && (
        <SonarSharingGalleryModal
          open={showGalleryModal}
          onClose={() => setShowGalleryModal(false)}
          patientName={cleanPatientName}
          visitDate={effectiveVisitDate}
          alreadyAttachedKeys={attachedKeySet}
          watchState={watchState}
          isLoading={isWatcherLoading}
          onRefresh={onRefreshWatcher}
          onSelectFolder={onSelectFolder}
          onOpenFolder={onOpenFolder}
          onAttachFiles={handleAttachBatchFromGallery}
          onDeleteFiles={onDeleteSharingFiles}
          onCleanupOld={onCleanupOldSharing}
        />
      )}
    </div>
  );
});
