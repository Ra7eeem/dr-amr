'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  RefreshCw,
  FolderSearch,
  FolderOpen,
  CheckCircle2,
  Image as ImageIcon,
  Film,
  Maximize2,
  Trash2,
  Search,
  Loader2,
  Check,
  Sparkles,
  Folder,
  Clock,
} from 'lucide-react';
import { toast } from 'sonner';
import { appConfirm } from '@/shared/components/confirm-dialog-provider';
import { SonarWatchFile, SonarWatchState } from '../hooks/use-sonar-watcher';
import { DicomCinePlayer } from './dicom-cine-player';

interface SonarSharingGalleryModalProps {
  open: boolean;
  onClose: () => void;
  patientName?: string;
  visitDate?: string;
  alreadyAttachedKeys?: Set<string>;
  watchState: SonarWatchState;
  isLoading?: boolean;
  onRefresh: () => Promise<void>;
  onSelectFolder: () => Promise<any>;
  onOpenFolder: () => Promise<void>;
  onAttachFiles: (files: SonarWatchFile[], deleteAfterAttach: boolean) => Promise<void>;
  onDeleteFiles?: (
    fileKeys: string[]
  ) => Promise<{ deletedCount: number; deletedFolders: number; state: SonarWatchState } | null>;
  onCleanupOld?: (
    olderThanDays: number
  ) => Promise<{ deletedCount: number; deletedFolders: number; state: SonarWatchState } | null>;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateTime(ts?: number): string {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    return d.toLocaleString('ar-EG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function SonarSharingGalleryModal({
  open,
  onClose,
  patientName,
  visitDate,
  alreadyAttachedKeys,
  watchState,
  isLoading = false,
  onRefresh,
  onSelectFolder,
  onOpenFolder,
  onAttachFiles,
  onDeleteFiles,
  onCleanupOld,
}: SonarSharingGalleryModalProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'unattached' | 'image' | 'video'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [deleteAfterAttach, setDeleteAfterAttach] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCleaning, setIsCleaning] = useState(false);
  const [previewFile, setPreviewFile] = useState<SonarWatchFile | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedKeys(new Set());
    void onRefresh();
  }, [open, onRefresh]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewFile) setPreviewFile(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, previewFile, onClose]);

  const getFileKey = (f: SonarWatchFile) => f.relPath || f.name;

  const isAttached = (f: SonarWatchFile) => {
    if (!alreadyAttachedKeys || alreadyAttachedKeys.size === 0) return false;
    return (
      alreadyAttachedKeys.has(f.name) ||
      (f.relPath ? alreadyAttachedKeys.has(f.relPath) : false)
    );
  };

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (watchState.files || []).filter((f) => {
      if (filterMode === 'unattached' && isAttached(f)) return false;
      if (filterMode === 'image' && f.kind !== 'image') return false;
      if (filterMode === 'video' && f.kind !== 'video') return false;
      if (q) {
        const hay = `${f.name} ${f.parentFolder || ''} ${f.dicomMeta?.patientName || ''} ${f.relPath || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [watchState.files, filterMode, searchQuery, alreadyAttachedKeys]);

  const attachedInSharingKeys = useMemo(
    () => (watchState.files || []).filter((f) => isAttached(f)).map((f) => getFileKey(f)),
    [watchState.files, alreadyAttachedKeys]
  );

  if (!open) return null;

  const cleanPatientName = String(patientName || '').trim();

  const toggleSelect = (f: SonarWatchFile) => {
    const key = getFileKey(f);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleAttachSelected = async () => {
    const chosen = (watchState.files || []).filter((f) => selectedKeys.has(getFileKey(f)));
    if (chosen.length === 0 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onAttachFiles(chosen, deleteAfterAttach);
      setSelectedKeys(new Set());
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAttachSingle = async (file: SonarWatchFile) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onAttachFiles([file], deleteAfterAttach);
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        next.delete(getFileKey(file));
        return next;
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCleanAttachedOnly = async () => {
    if (!onDeleteFiles || attachedInSharingKeys.length === 0 || isCleaning) return;
    const confirmed = await appConfirm({
      title: 'تنظيف الملفات المحفوظة من مجلد الـ Sharing',
      message: `سيتم حذف ${attachedInSharingKeys.length} ملف من مجلد الـ Sharing (فقط الملفات التي تم التأكد من حفظها بالفعل داخل ملف المريض) وتنظيف الفولدرات الفارغة.\n\nالصور المحفوظة في ملفات المرضى لن تتأثر نهائياً.`,
      confirmText: 'حذف المحفوظ من الـ Sharing',
      cancelText: 'إلغاء',
      variant: 'danger',
    });
    if (!confirmed) return;
    setIsCleaning(true);
    try {
      const res = await onDeleteFiles(attachedInSharingKeys);
      if (res) {
        toast.success(`تم تنظيف ${res.deletedCount} ملف و ${res.deletedFolders} فولدر فارغ من الـ Sharing ✓`);
      }
    } finally {
      setIsCleaning(false);
    }
  };

  const handleCleanOld = async (days: number) => {
    if (!onCleanupOld || isCleaning) return;
    const confirmed = await appConfirm({
      title: days > 0 ? `تنظيف ملفات الـ Sharing الأقدم من ${days} أيام` : 'تفريغ مجلد الـ Sharing بالكامل',
      message:
        days > 0
          ? `سيتم حذف الملفات الأقدم من ${days} أيام داخل مجلد الـ Sharing وتنظيف الفولدرات الفارغة لتوفير المساحة.\n\nأي صور تم حفظها مسبقاً داخل ملفات المرضى ستظل محفوظة بأمان.`
          : `سيتم حذف جميع الملفات الموجودة حالياً داخل مجلد الـ Sharing فقط.\n\nتأكد من إرفاق الصور المهمة أولاً (الصور المحفوظة في ملفات المرضى لن تتأثر).`,
      confirmText: 'تأكيد التنظيف',
      cancelText: 'إلغاء',
      variant: 'danger',
    });
    if (!confirmed) return;
    setIsCleaning(true);
    try {
      const res = await onCleanupOld(days);
      if (res) {
        toast.success(
          res.deletedCount > 0
            ? `تم مسح ${res.deletedCount} ملف قديم و ${res.deletedFolders} فولدر فارغ ✓`
            : 'لا توجد ملفات قديمة لحذفها حالياً'
        );
      }
    } finally {
      setIsCleaning(false);
    }
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-[95] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl max-h-[92vh] bg-white rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-l from-cyan-950 via-slate-900 to-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-black">
                  معرض صور وفيديوهات مجلد السونار (Sharing)
                </h3>
                {cleanPatientName && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-black">
                    سيُحفظ باسم: {cleanPatientName}
                    {visitDate ? ` (${visitDate})` : ''}
                  </span>
                )}
              </div>
              <p dir="ltr" className="text-[11px] text-slate-300 font-mono truncate mt-0.5 text-right">
                {watchState.folder || 'لم يتم تحديد مجلد السونار بعد'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => void onRefresh()}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
            <button
              type="button"
              onClick={() => void onSelectFolder()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-black cursor-pointer"
            >
              <FolderSearch className="w-3.5 h-3.5" />
              <span>{watchState.folder ? 'تغيير المجلد' : 'تحديد المجلد'}</span>
            </button>
            {watchState.folder && (
              <button
                type="button"
                onClick={() => void onOpenFolder()}
                title="فتح المجلد في ويندوز"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-amber-300 cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-rose-600 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Toolbar: Filters + Search + Safe Cleanup */}
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'all', label: `الكل (${watchState.files.length})` },
                {
                  id: 'unattached',
                  label: `غير مرفقة (${watchState.files.filter((f) => !isAttached(f)).length})`,
                },
                {
                  id: 'image',
                  label: `صور (${watchState.files.filter((f) => f.kind === 'image').length})`,
                },
                {
                  id: 'video',
                  label: `فيديو (${watchState.files.filter((f) => f.kind === 'video').length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-3 py-1 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  filterMode === tab.id
                    ? 'bg-cyan-700 text-white shadow-2xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:border-cyan-300'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث باسم الفولدر أو الملف..."
                className="pr-8 pl-3 py-1 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:border-cyan-500 w-48"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {onDeleteFiles && attachedInSharingKeys.length > 0 && (
              <button
                type="button"
                onClick={() => void handleCleanAttachedOnly()}
                disabled={isCleaning}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-black cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>تنظيف المحفوظ فقط ({attachedInSharingKeys.length})</span>
              </button>
            )}
            {onCleanupOld && watchState.files.length > 0 && (
              <button
                type="button"
                onClick={() => void handleCleanOld(7)}
                disabled={isCleaning}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>حذف الأقدم من 7 أيام</span>
              </button>
            )}
          </div>
        </div>

        {/* Visual Thumbnail Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-100/60">
          {!watchState.folder ? (
            <div className="py-16 text-center space-y-3">
              <FolderSearch className="w-12 h-12 text-cyan-600 mx-auto" />
              <p className="text-sm font-black text-slate-800">
                لم يتم ربط مجلد الـ Sharing الخاص بجهاز السونار بعد
              </p>
              <button
                type="button"
                onClick={() => void onSelectFolder()}
                className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-black cursor-pointer"
              >
                تحديد مجلد السونار الآن
              </button>
            </div>
          ) : filteredFiles.length === 0 ? (
            <div className="py-16 text-center space-y-2 text-slate-400">
              <ImageIcon className="w-11 h-11 mx-auto opacity-50" />
              <p className="text-sm font-bold text-slate-600">
                لا توجد صور أو فيديوهات مطابقة في مجلد السونار حالياً
              </p>
              <p className="text-xs">
                أي فولدر أو ملف DICOM يرسله جهاز السونار سيظهر هنا تلقائياً كصورة أو فيديو جاهز للمعاينة.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {filteredFiles.map((file) => {
                const key = getFileKey(file);
                const selected = selectedKeys.has(key);
                const attached = isAttached(file);
                return (
                  <div
                    key={key}
                    onClick={() => toggleSelect(file)}
                    className={`group rounded-2xl border-2 bg-white overflow-hidden shadow-xs transition-all cursor-pointer flex flex-col ${
                      selected
                        ? 'border-cyan-600 ring-2 ring-cyan-300/60'
                        : attached
                        ? 'border-emerald-300/90 hover:border-emerald-500'
                        : 'border-slate-200 hover:border-cyan-400'
                    }`}
                  >
                    {/* Thumbnail Area */}
                    <div className="relative aspect-4/3 bg-slate-950 flex items-center justify-center overflow-hidden">
                      {file.kind === 'video' && !file.isDicomCine ? (
                        file.isChromiumPlayable ? (
                          <video
                            src={file.streamUrl}
                            preload="metadata"
                            muted
                            playsInline
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <Film className="w-10 h-10 text-cyan-400" />
                        )
                      ) : (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={file.streamUrl}
                          alt={file.name}
                          loading="lazy"
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200"
                        />
                      )}

                      {/* Top Right Checkbox */}
                      <div
                        className={`absolute top-2 right-2 w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all ${
                          selected
                            ? 'bg-cyan-600 border-cyan-400 text-white shadow'
                            : 'bg-black/55 border-white/70 text-transparent group-hover:border-white'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>

                      {/* Top Left Badges & Zoom */}
                      <div className="absolute top-2 left-2 flex items-center gap-1">
                        {attached && (
                          <span className="px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black shadow">
                            محفوظة ✓
                          </span>
                        )}
                        {file.isDicom && (
                          <span className="px-1.5 py-0.5 rounded-md bg-cyan-600/90 text-white text-[9.5px] font-mono font-black">
                            {file.isDicomCine ? `DICOM فيديو (${file.dicomMeta?.frameCount || ''})` : 'DICOM'}
                          </span>
                        )}
                        {file.kind === 'video' && !file.isDicom && (
                          <span className="px-1.5 py-0.5 rounded-md bg-indigo-600/90 text-white text-[9.5px] font-black">
                            فيديو
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewFile(file);
                        }}
                        title="معاينة مكبّرة"
                        className="absolute bottom-2 left-2 p-1.5 rounded-lg bg-black/70 hover:bg-cyan-600 text-white opacity-90 hover:opacity-100 cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Metadata + Quick 1-click Attach */}
                    <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="text-[11px] font-black text-slate-800 truncate" title={file.relPath || file.name}>
                          {file.dicomMeta?.patientName
                            ? `${file.dicomMeta.patientName} · ${file.name}`
                            : file.name}
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500">
                          <span className="truncate flex items-center gap-1" title={file.parentFolder || ''}>
                            {file.parentFolder && (
                              <>
                                <Folder className="w-3 h-3 text-amber-500 shrink-0" />
                                <span className="truncate max-w-[95px]">{file.parentFolder}</span>
                              </>
                            )}
                          </span>
                          <span className="shrink-0 font-mono">
                            {formatDateTime(file.mtimeMs)} • {formatBytes(file.size)}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleAttachSingle(file);
                        }}
                        className={`w-full py-1.5 rounded-xl text-[11px] font-black transition-all cursor-pointer disabled:opacity-50 ${
                          attached
                            ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-cyan-700 hover:bg-cyan-800 text-white'
                        }`}
                      >
                        {attached
                          ? 'مرفقة بالفعل ✓ (إعادة حفظ)'
                          : cleanPatientName
                          ? `حفظ باسم "${cleanPatientName.split(' ').slice(0, 2).join(' ')}"`
                          : 'حفظ وإرفاق بالملف'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={deleteAfterAttach}
              onChange={(e) => setDeleteAfterAttach(e.target.checked)}
              className="w-4 h-4 accent-cyan-700 rounded cursor-pointer"
            />
            <span>حذف النسخة الأصلية من مجلد الـ Sharing تلقائياً بعد التأكد من حفظها في البرنامج</span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              إغلاق
            </button>
            <button
              type="button"
              disabled={selectedKeys.size === 0 || isSubmitting}
              onClick={() => void handleAttachSelected()}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>
                {isSubmitting
                  ? 'جاري التحويل والحفظ...'
                  : cleanPatientName
                  ? `حفظ المحدد (${selectedKeys.size}) باسم ${cleanPatientName.split(' ').slice(0, 2).join(' ')}`
                  : `حفظ المحدد (${selectedKeys.size})`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Fullscreen Preview Lightbox inside Modal */}
      {previewFile && (
        <div
          onClick={() => setPreviewFile(null)}
          className="fixed inset-0 z-[110] bg-black/90 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl rounded-2xl overflow-hidden bg-slate-950 border border-slate-700 shadow-2xl flex flex-col max-h-[90vh]"
          >
            <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black truncate">{previewFile.name}</div>
                {previewFile.relPath && (
                  <div dir="ltr" className="text-[10px] text-slate-400 font-mono truncate text-right">
                    {previewFile.relPath}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={async () => {
                    await handleAttachSingle(previewFile);
                    setPreviewFile(null);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer"
                >
                  حفظ في ملف المريض ✓
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-black flex items-center justify-center p-2 overflow-hidden">
              {previewFile.isDicomCine &&
              previewFile.dicomCineFrames &&
              previewFile.dicomCineFrames.length > 1 ? (
                <DicomCinePlayer
                  frames={previewFile.dicomCineFrames}
                  fps={previewFile.dicomCineFps || 15}
                  title={previewFile.name}
                  maxHeightClass="max-h-[75vh]"
                />
              ) : previewFile.kind === 'video' ? (
                <video
                  src={previewFile.streamUrl}
                  controls
                  autoPlay
                  playsInline
                  className="max-w-full max-h-[75vh] object-contain"
                />
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewFile.streamUrl}
                  alt={previewFile.name}
                  className="max-w-full max-h-[75vh] object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
