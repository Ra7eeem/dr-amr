'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Image as ImageIcon, Eye, X, Images, Film, FileText } from 'lucide-react';
import { useAppLocale } from '@/shared/hooks/use-app-locale';
import { PatientAttachmentItem, PatientDetails } from '../types/patient';

interface PatientAttachmentsCardProps {
  details: PatientDetails;
  attachments?: PatientAttachmentItem[];
  onOpenSonarGallery?: () => void;
  sonarFilesCount?: number;
}

export function PatientAttachmentsCard({
  details,
  attachments: propAttachments,
  onOpenSonarGallery,
  sonarFilesCount,
}: PatientAttachmentsCardProps) {
  const { tr } = useAppLocale();
  const attachments = propAttachments ?? details.attachments ?? [];
  const [previewItem, setPreviewItem] = useState<PatientAttachmentItem | null>(null);

  const isVideo = (att: PatientAttachmentItem) =>
    String(att.mimeType || '').startsWith('video/') ||
    /\.(mp4|webm|mov|avi|mkv|m4v)$/i.test(att.fileName || '');

  const isImage = (att: PatientAttachmentItem) =>
    String(att.mimeType || '').startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(att.fileName || '');

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-100 shadow-xs text-start select-none">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-4 flex-wrap">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-black text-[#074C3A]">
            {tr('المرفقات والتحاليل', 'Attachments & Labs')}
          </h3>
          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-bold font-sans">
            {tr(`${attachments.length} ملف`, `${attachments.length} files`)}
          </span>
        </div>

        {onOpenSonarGallery && (
          <button
            type="button"
            onClick={onOpenSonarGallery}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-black transition-all cursor-pointer shadow-2xs"
            title={tr('جلب صور أو فيديوهات من مجلد السونار (Sharing)', 'Import from Sonar Sharing folder')}
          >
            <Images className="w-3.5 h-3.5" />
            <span>
              {tr('من الـ Sharing', 'From Sharing')}
              {typeof sonarFilesCount === 'number' && sonarFilesCount > 0
                ? ` (${sonarFilesCount})`
                : ''}
            </span>
          </button>
        )}
      </div>

      {attachments.length === 0 ? (
        <div className="p-6 text-center text-slate-400 text-xs space-y-2">
          <ImageIcon className="w-8 h-8 text-slate-300 mx-auto" />
          <p>{tr('لا توجد مرفقات أو صور أشعة مسجلة لهذا المريض', 'No attachments or imaging recorded for this patient')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5">
          {attachments.slice(0, 9).map((att, idx) => {
            const vid = isVideo(att);
            const img = isImage(att);
            return (
              <button
                key={att.id || idx}
                type="button"
                onClick={() => setPreviewItem(att)}
                title={att.fileName}
                className="group relative aspect-square rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 hover:border-[#0B7B5E] transition-all cursor-pointer shadow-2xs flex items-center justify-center"
              >
                {img ? (
                  <Image
                    src={att.url}
                    alt={att.fileName || tr('مرفق طبي', 'Medical attachment')}
                    fill
                    sizes="(max-width: 768px) 33vw, 120px"
                    className="object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                ) : vid ? (
                  <div className="flex flex-col items-center gap-1 text-cyan-300">
                    <Film className="w-6 h-6" />
                    <span className="text-[9px] font-black">فيديو</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1 text-slate-300">
                    <FileText className="w-6 h-6" />
                    <span className="text-[9px] font-black uppercase">PDF</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-slate-900/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                  <Eye className="w-5 h-5 drop-shadow-sm" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* مودال معاينة الصورة أو الفيديو بحجم كبير */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-xs animate-in fade-in"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="relative max-w-3xl max-h-[88vh] w-full bg-white rounded-3xl p-3 overflow-hidden shadow-2xl flex flex-col gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-2 pt-1">
              <span className="text-xs font-black text-slate-800 truncate">{previewItem.fileName}</span>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-700 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative w-full h-[70vh] bg-slate-950 rounded-2xl overflow-hidden flex items-center justify-center">
              {isVideo(previewItem) ? (
                <video
                  src={previewItem.url}
                  controls
                  autoPlay
                  playsInline
                  className="max-w-full max-h-full object-contain"
                />
              ) : isImage(previewItem) ? (
                <Image
                  src={previewItem.url}
                  alt={previewItem.fileName || tr('معاينة المرفق الطبي', 'Medical attachment preview')}
                  fill
                  className="object-contain"
                />
              ) : (
                <iframe
                  src={previewItem.url}
                  title={previewItem.fileName}
                  className="w-full h-full border-0 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

