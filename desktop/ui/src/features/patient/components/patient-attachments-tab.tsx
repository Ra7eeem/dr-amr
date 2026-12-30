'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import {
  FileText,
  Image as ImageIcon,
  Eye,
  Download,
  ExternalLink,
  Calendar,
  X,
  Film,
  Images,
  Upload,
  Trash2,
  Loader2,
} from 'lucide-react';
import { useAppLocale } from '@/shared/hooks/use-app-locale';
import { PatientAttachmentItem, PatientDetails } from '../types/patient';

interface PatientAttachmentsTabProps {
  details: PatientDetails;
  attachments?: PatientAttachmentItem[];
  onOpenSonarGallery?: () => void;
  sonarFilesCount?: number;
  onUploadManualFiles?: (files: FileList) => Promise<void>;
  isUploadingManual?: boolean;
  onDeleteAttachment?: (attachmentId: string) => Promise<void>;
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = d.getDate().toString().padStart(2, '0');
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return dateStr;
  }
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function PatientAttachmentsTab({
  details,
  attachments: propAttachments,
  onOpenSonarGallery,
  sonarFilesCount,
  onUploadManualFiles,
  isUploadingManual = false,
  onDeleteAttachment,
}: PatientAttachmentsTabProps) {
  const { tr } = useAppLocale();
  const attachments = propAttachments ?? details.attachments ?? [];
  const [previewAttachment, setPreviewAttachment] = useState<PatientAttachmentItem | null>(null);
  const manualUploadRef = useRef<HTMLInputElement>(null);

  const isImage = (mime?: string, fileName?: string) => {
    if (mime?.startsWith('image/')) return true;
    const ext = fileName?.split('.').pop()?.toLowerCase();
    return ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'svg'].includes(ext || '');
  };

  const isVideo = (mime?: string, fileName?: string) => {
    if (mime?.startsWith('video/')) return true;
    const ext = fileName?.split('.').pop()?.toLowerCase();
    return ['mp4', 'webm', 'mov', 'avi', 'mkv', 'm4v'].includes(ext || '');
  };

  return (
    <div className="space-y-5 p-4 sm:p-6 text-start select-none">
      {/* 1. رأس القسم والإحصائية وأزرار الإضافة */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h4 className="text-base font-black text-[#074C3A]">
            {tr('المرفقات والتحاليل وصور السونار والأشعة', 'Medical Attachments, Ultrasound & Imaging')}
          </h4>
          <p className="text-xs text-slate-400 mt-0.5">
            {tr(
              'جميع الصور والفيديوهات محفوظة بشكل دائم باسم المريض داخل البرنامج حتى بعد تفريغ مجلد الـ Sharing',
              'All images and videos are permanently saved under the patient name inside the clinic system'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
          {onOpenSonarGallery && (
            <button
              type="button"
              onClick={onOpenSonarGallery}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-black transition-all cursor-pointer shadow-2xs"
            >
              <Images className="w-3.5 h-3.5" />
              <span>
                {tr('جلب من مجلد السونار (Sharing)', 'Pick from Sonar Sharing')}
                {typeof sonarFilesCount === 'number' && sonarFilesCount > 0
                  ? ` (${sonarFilesCount})`
                  : ''}
              </span>
            </button>
          )}

          {onUploadManualFiles && (
            <>
              <input
                ref={manualUploadRef}
                type="file"
                multiple
                accept="image/*,video/*,application/pdf,.dcm,.dsm,.dicom,.ima,application/dicom"
                className="hidden"
                onChange={(e) => {
                  const files = e.target.files;
                  if (files && files.length > 0) {
                    void onUploadManualFiles(files);
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={isUploadingManual}
                onClick={() => manualUploadRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-black transition-all cursor-pointer disabled:opacity-50"
              >
                {isUploadingManual ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{isUploadingManual ? tr('جاري الرفع...', 'Uploading...') : tr('+ رفع صورة / DICOM', '+ Upload / DICOM')}</span>
              </button>
            </>
          )}

          <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-[#0B7B5E]" />
            <span>{tr(`${attachments.length} مرفق`, `${attachments.length} files`)}</span>
          </span>
        </div>
      </div>

      {/* 2. معرض المرفقات */}
      {attachments.length === 0 ? (
        <div className="p-12 text-center bg-slate-50/60 rounded-3xl border border-dashed border-slate-200 text-slate-400 space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2">
            <ImageIcon className="w-6 h-6 text-slate-300" />
          </div>
          <h5 className="font-bold text-sm text-slate-700">
            {tr('لا توجد مرفقات أو صور مسجلة حتى الآن', 'No attachments recorded yet')}
          </h5>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {tr(
              'يمكن للطبيب أو الاستقبال إرفاق صور الأشعة والتحاليل والفحوصات الطبية مباشرة أثناء تسجيل الحجز أو في استمارة الكشف الطبي.',
              'Imaging and lab files can be attached during booking or inside the examination form.'
            )}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {attachments.map((att, idx) => {
            const isImg = isImage(att.mimeType, att.fileName);
            const isVid = isVideo(att.mimeType, att.fileName);

            return (
              <div
                key={att.id || idx}
                className="group bg-white rounded-2xl border border-slate-200/90 hover:border-[#0B7B5E] shadow-2xs hover:shadow-xs transition-all overflow-hidden flex flex-col justify-between"
              >
                {/* منطقة المعاينة البصرية */}
                <div
                  onClick={() => setPreviewAttachment(att)}
                  className="relative aspect-4/3 bg-slate-950/90 cursor-pointer overflow-hidden flex items-center justify-center"
                >
                  {isImg ? (
                    <Image
                      src={att.url}
                      alt={att.fileName || tr('مرفق طبي', 'Medical attachment')}
                      fill
                      sizes="(max-width: 768px) 50vw, 220px"
                      className="object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : isVid ? (
                    <video
                      src={att.url}
                      preload="metadata"
                      muted
                      playsInline
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-slate-300">
                      <FileText className="w-10 h-10 text-slate-300 stroke-[1.5]" />
                      <span className="text-[11px] font-bold text-slate-300 uppercase">
                        {att.fileName?.split('.').pop() || 'PDF'}
                      </span>
                    </div>
                  )}

                  {isVid && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-cyan-600/90 text-white text-[10px] font-black inline-flex items-center gap-1">
                      <Film className="w-3 h-3" />
                      <span>فيديو</span>
                    </span>
                  )}

                  {/* طبقة التمرير التفاعلية (Hover Overlay) */}
                  <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 text-white">
                    <button
                      type="button"
                      className="w-9 h-9 rounded-xl bg-white/90 hover:bg-white text-slate-800 flex items-center justify-center shadow-md transition-transform active:scale-95 cursor-pointer"
                      title={tr('معاينة', 'Preview')}
                    >
                      <Eye className="w-4 h-4 text-[#0B7B5E]" />
                    </button>
                    <a
                      href={att.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="w-9 h-9 rounded-xl bg-white/90 hover:bg-white text-slate-800 flex items-center justify-center shadow-md transition-transform active:scale-95 cursor-pointer"
                      title={tr('فتح في نافذة جديدة', 'Open in new tab')}
                    >
                      <ExternalLink className="w-4 h-4 text-slate-700" />
                    </a>
                    {onDeleteAttachment && att.source === 'patient' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void onDeleteAttachment(att.id);
                        }}
                        className="w-9 h-9 rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white flex items-center justify-center shadow-md transition-transform active:scale-95 cursor-pointer"
                        title={tr('حذف من الملف', 'Remove from profile')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* تفاصيل الملف والمعلومات */}
                <div className="p-3 bg-white space-y-2">
                  <div className="flex items-start justify-between gap-1.5">
                    <h5
                      className="text-xs font-bold text-slate-800 truncate leading-tight flex-1"
                      title={att.fileName}
                    >
                      {att.fileName || tr('ملف بدون اسم', 'Untitled file')}
                    </h5>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-100">
                    <span className="flex items-center gap-1 font-mono">
                      <Calendar className="w-3 h-3 text-slate-300" />
                      <span>{formatDate(att.uploadedAt)}</span>
                    </span>

                    {att.fileSize && (
                      <span className="font-mono font-bold text-slate-500">
                        {formatFileSize(att.fileSize)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. مودال المعاينة المكبرة (Lightbox Modal) */}
      {previewAttachment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in"
          onClick={() => setPreviewAttachment(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] w-full bg-white rounded-3xl p-4 sm:p-5 overflow-hidden shadow-2xl flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            {/* شريط رأس المودال */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="text-start">
                <h4 className="text-sm font-black text-slate-800 truncate max-w-md">
                  {previewAttachment.fileName || tr('معاينة المرفق الطبي', 'Attachment preview')}
                </h4>
                <div className="flex items-center gap-3 text-xs text-slate-400 mt-0.5">
                  <span>{formatDate(previewAttachment.uploadedAt)}</span>
                  {previewAttachment.fileSize && (
                    <span>• {formatFileSize(previewAttachment.fileSize)}</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={previewAttachment.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={previewAttachment.fileName}
                  className="h-8.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{tr('تحميل', 'Download')}</span>
                </a>

                <button
                  type="button"
                  onClick={() => setPreviewAttachment(null)}
                  className="w-8.5 h-8.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* منطقة العرض */}
            <div className="relative w-full h-[65vh] bg-slate-950 rounded-2xl overflow-hidden flex items-center justify-center">
              {isVideo(previewAttachment.mimeType, previewAttachment.fileName) ? (
                <video
                  src={previewAttachment.url}
                  controls
                  autoPlay
                  playsInline
                  className="max-w-full max-h-full object-contain"
                />
              ) : isImage(previewAttachment.mimeType, previewAttachment.fileName) ? (
                <Image
                  src={previewAttachment.url}
                  alt={previewAttachment.fileName || tr('معاينة المرفق', 'Attachment preview')}
                  fill
                  className="object-contain"
                />
              ) : (
                <iframe
                  src={previewAttachment.url}
                  title={previewAttachment.fileName}
                  className="w-full h-full rounded-2xl border-0 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
