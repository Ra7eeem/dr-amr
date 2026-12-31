'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FolderOpen,
  HardDriveDownload,
  Phone,
  Share2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppLocale } from '@/shared/hooks/use-app-locale';

export interface ExportedExamPdfInfo {
  filePath: string;
  fileName: string;
  sizeBytes?: number;
  copiedToClipboard?: boolean;
}

interface ExamPdfShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  pdfInfo: ExportedExamPdfInfo | null;
  patientName?: string;
  patientPhone?: string;
  clinicLabel?: string;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function WhatsAppIcon({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" className={className} aria-hidden="true">
      <path d="M16.002 3.2C8.944 3.2 3.2 8.944 3.2 16.002c0 2.258.59 4.462 1.71 6.404L3.1 29.02l6.79-1.78a12.74 12.74 0 0 0 6.112 1.56h.005c7.056 0 12.8-5.744 12.8-12.798 0-3.42-1.332-6.634-3.75-9.052A12.716 12.716 0 0 0 16.002 3.2zm0 23.436h-.004a10.6 10.6 0 0 1-5.405-1.48l-.388-.23-4.03 1.057 1.076-3.928-.252-.402a10.574 10.574 0 0 1-1.622-5.65c0-5.86 4.768-10.628 10.63-10.628 2.838 0 5.506 1.106 7.512 3.114a10.556 10.556 0 0 1 3.11 7.516c0 5.86-4.77 10.63-10.627 10.63zm5.828-7.96c-.32-.16-1.89-.932-2.182-1.038-.293-.107-.506-.16-.72.16-.213.32-.826 1.038-1.012 1.252-.186.213-.373.24-.692.08-.32-.16-1.348-.497-2.568-1.584-.95-.847-1.59-1.894-1.776-2.214-.187-.32-.02-.493.14-.652.144-.144.32-.373.48-.56.16-.186.213-.32.32-.533.106-.213.053-.4-.027-.56-.08-.16-.72-1.734-.986-2.374-.26-.624-.524-.54-.72-.55-.186-.01-.4-.01-.613-.01-.213 0-.56.08-.853.4-.293.32-1.12 1.093-1.12 2.667 0 1.573 1.146 3.093 1.306 3.306.16.213 2.256 3.445 5.466 4.832.764.33 1.36.527 1.825.674.766.244 1.464.21 2.016.127.615-.092 1.89-.773 2.156-1.52.266-.746.266-1.386.186-1.52-.08-.133-.293-.213-.612-.373z" />
    </svg>
  );
}

function TelegramIcon({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" className={className} aria-hidden="true">
      <path d="M16 3C8.82 3 3 8.82 3 16s5.82 13 13 13 13-5.82 13-13S23.18 3 16 3zm6.38 8.91-2.17 10.22c-.16.73-.6.91-1.21.57l-3.35-2.47-1.62 1.56c-.18.18-.33.33-.68.33l.24-3.42 6.23-5.63c.27-.24-.06-.37-.42-.14l-7.7 4.85-3.32-1.04c-.72-.22-.74-.72.15-1.07l12.97-5c.6-.22 1.13.15.88 1.24z" />
    </svg>
  );
}

export function ExamPdfShareModal({
  isOpen,
  onClose,
  pdfInfo,
  patientName,
  patientPhone,
  clinicLabel,
}: ExamPdfShareModalProps) {
  const { dir, tr } = useAppLocale();
  const [recipientPhone, setRecipientPhone] = useState('');
  const [copiedRecently, setCopiedRecently] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setRecipientPhone('');
    setCopiedRecently(Boolean(pdfInfo?.copiedToClipboard));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, pdfInfo?.copiedToClipboard, onClose]);

  if (!isOpen || !pdfInfo) return null;

  const electronApi =
    typeof window !== 'undefined' ? (window as any).electronAPI : undefined;

  const defaultShareMessage = tr(
    `ورقة الكشف الطبي للمريض: ${patientName || 'المريض'}${clinicLabel ? ` — ${clinicLabel}` : ''}`,
    `Medical examination report for ${patientName || 'Patient'}${clinicLabel ? ` — ${clinicLabel}` : ''}`
  );

  const handleShareChannel = async (channel: 'whatsapp' | 'telegram') => {
    const cleanTarget = recipientPhone.trim();
    const digitsOnly = cleanTarget.replace(/[^\d]/g, '').replace(/^00/, '');
    const waPhone =
      digitsOnly.startsWith('01') && digitsOnly.length === 11
        ? `2${digitsOnly}`
        : digitsOnly.startsWith('1') && digitsOnly.length === 10
        ? `20${digitsOnly}`
        : digitsOnly.length >= 7
        ? digitsOnly
        : '';
    const fallbackUrl =
      channel === 'whatsapp'
        ? waPhone
          ? `https://wa.me/${waPhone}?text=${encodeURIComponent(defaultShareMessage)}`
          : 'https://web.whatsapp.com/'
        : cleanTarget.startsWith('@') && cleanTarget.length > 2
        ? `https://t.me/${cleanTarget.slice(1).replace(/[^\w]/g, '')}`
        : waPhone
        ? `https://t.me/+${waPhone}`
        : 'https://web.telegram.org/';

    if (!electronApi?.pdfShareExternal) {
      window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    setBusyAction(channel);
    try {
      const res = await electronApi.pdfShareExternal({
        channel,
        filePath: pdfInfo.filePath,
        phone: cleanTarget || undefined,
        message: defaultShareMessage,
      });
      if (res?.success) {
        if (res.copiedToClipboard) setCopiedRecently(true);
        toast.success(
          channel === 'whatsapp'
            ? tr(
                'تم نسخ ملف الـ PDF وفتح واتساب ✓ — اضغط Ctrl+V داخل المحادثة لإرساله فوراً',
                'PDF copied & WhatsApp opened ✓ — press Ctrl+V in the chat to attach & send'
              )
            : tr(
                'تم نسخ ملف الـ PDF وفتح تليجرام ✓ — اضغط Ctrl+V داخل المحادثة لإرساله فوراً',
                'PDF copied & Telegram opened ✓ — press Ctrl+V in the chat to attach & send'
              ),
          { duration: 7500 }
        );
      } else {
        window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
        toast.info(
          tr(
            'تم فتح الرابط في المتصفح — اضغط Ctrl+V أو اسحب الملف من المجلد لإرساله',
            'Opened in browser — press Ctrl+V or drag the PDF file from the folder'
          )
        );
      }
    } catch {
      window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveCopyAs = async () => {
    if (!electronApi?.pdfSaveCopyAs) return;
    setBusyAction('usb');
    try {
      const res = await electronApi.pdfSaveCopyAs(pdfInfo.filePath, pdfInfo.fileName);
      if (res?.success) {
        toast.success(
          tr('تم حفظ نسخة الـ PDF في المكان المختار بنجاح ✓', 'PDF copy saved successfully ✓')
        );
      } else if (!res?.canceled && res?.error) {
        toast.error(res.error);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handlePreviewPdf = async () => {
    if (!electronApi?.pdfOpenFile) return;
    setBusyAction('preview');
    try {
      const res = await electronApi.pdfOpenFile(pdfInfo.filePath);
      if (!res?.success && res?.error) {
        toast.error(res.error);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyFile = async () => {
    if (!electronApi?.pdfCopyFileToClipboard) return;
    const res = await electronApi.pdfCopyFileToClipboard(pdfInfo.filePath);
    if (res?.success) {
      setCopiedRecently(true);
      toast.success(
        tr('تم نسخ ملف الـ PDF ✓ — اضغط Ctrl+V في واتساب أو تليجرام', 'PDF copied ✓ — press Ctrl+V to paste')
      );
    } else {
      toast.error(tr('تعذر نسخ الملف للحافظة', 'Could not copy file to clipboard'));
    }
  };

  const handleOpenFolder = async () => {
    if (!electronApi?.pdfShowInFolder) return;
    await electronApi.pdfShowInFolder(pdfInfo.filePath);
  };

  const sizeLabel = formatFileSize(pdfInfo.sizeBytes);

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 print:hidden"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={tr('مشاركة ورقة الكشف PDF', 'Share Examination PDF')}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-white border border-emerald-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* الترويسة */}
        <div className="bg-[#074C3A] text-white px-5 py-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/25 border border-emerald-300/40 flex items-center justify-center shrink-0">
              <Share2 className="w-5 h-5 text-emerald-200" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>{tr('ورقة الكشف PDF جاهزة للمشاركة', 'Examination PDF Ready to Share')}</span>
              </h3>
              <p className="text-[11px] font-bold text-emerald-100/90 mt-0.5 truncate" title={pdfInfo.filePath}>
                {pdfInfo.fileName}
                {sizeLabel ? ` · ${sizeLabel}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
            title={tr('إغلاق (Esc)', 'Close (Esc)')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* المحتوى */}
        <div className="p-5 space-y-4">
          {/* شريط الحالة والتوجيه السريع */}
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-950 font-bold min-w-0">
              <Check className="w-4 h-4 text-emerald-600 stroke-[3] shrink-0" />
              <span>
                {copiedRecently
                  ? tr(
                      'تم حفظ الملف تلقائياً ونسخه — اضغط على واتساب أو تليجرام ثم Ctrl+V للإرسال فوراً',
                      'Saved & copied automatically — open WhatsApp or Telegram and press Ctrl+V'
                    )
                  : tr(
                      'تم حفظ الملف تلقائياً في مجلد التنزيلات (Medora-PDFs) جاهز للمشاركة',
                      'Automatically saved to Downloads/Medora-PDFs and ready to share'
                    )}
              </span>
            </div>
          </div>

          {/* رقم المستلم (اختياري) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[#0B7B5E]" />
                <span>{tr('رقم واتساب / تليجرام المستلم (اختياري):', 'Recipient phone or @username (optional):')}</span>
              </label>

              {patientPhone && (
                <button
                  type="button"
                  onClick={() => setRecipientPhone(patientPhone)}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#074C3A] text-[11px] font-black cursor-pointer transition-colors"
                >
                  <span>{tr('استخدام رقم المريض:', 'Use patient phone:')}</span>
                  <span dir="ltr" className="font-mono">
                    {patientPhone}
                  </span>
                </button>
              )}
            </div>

            <input
              type="text"
              dir="ltr"
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              placeholder={tr('010xxxxxxxx أو @username (اتركه فارغاً لاختيار الشخص من التطبيق)', '010xxxxxxxx or @username (optional)')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#0B7B5E] focus:ring-2 focus:ring-emerald-500/15 px-3 py-2 text-xs font-mono font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          {/* شبكة أزرار المشاركة السريعة (واتساب / تليجرام / فلاشة USB / معاينة) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* واتساب */}
            <button
              type="button"
              onClick={() => void handleShareChannel('whatsapp')}
              disabled={busyAction !== null}
              className="group flex items-center gap-3 p-3.5 rounded-2xl border-2 border-[#25D366]/40 bg-[#25D366]/10 hover:bg-[#25D366] hover:border-[#1EBE5D] text-emerald-950 hover:text-white transition-all cursor-pointer text-start disabled:opacity-60"
            >
              <div className="w-11 h-11 rounded-2xl bg-[#25D366] group-hover:bg-white/20 text-white flex items-center justify-center shrink-0 shadow-xs">
                <WhatsAppIcon className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black leading-tight">
                  {tr('إرسال عبر واتساب', 'Send via WhatsApp')}
                </div>
                <div className="text-[11px] font-bold opacity-80 mt-0.5">
                  {tr('فتح واتساب + لصق فوري (Ctrl+V)', 'Open WhatsApp + paste (Ctrl+V)')}
                </div>
              </div>
            </button>

            {/* تليجرام */}
            <button
              type="button"
              onClick={() => void handleShareChannel('telegram')}
              disabled={busyAction !== null}
              className="group flex items-center gap-3 p-3.5 rounded-2xl border-2 border-[#229ED9]/40 bg-[#229ED9]/10 hover:bg-[#229ED9] hover:border-[#1B8BC2] text-sky-950 hover:text-white transition-all cursor-pointer text-start disabled:opacity-60"
            >
              <div className="w-11 h-11 rounded-2xl bg-[#229ED9] group-hover:bg-white/20 text-white flex items-center justify-center shrink-0 shadow-xs">
                <TelegramIcon className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black leading-tight">
                  {tr('إرسال عبر تليجرام', 'Send via Telegram')}
                </div>
                <div className="text-[11px] font-bold opacity-80 mt-0.5">
                  {tr('فتح تليجرام + لصق فوري (Ctrl+V)', 'Open Telegram + paste (Ctrl+V)')}
                </div>
              </div>
            </button>

            {/* حفظ على فلاشة USB أو مكان آخر */}
            <button
              type="button"
              onClick={() => void handleSaveCopyAs()}
              disabled={busyAction !== null}
              className="group flex items-center gap-3 p-3.5 rounded-2xl border border-amber-300 bg-amber-50/90 hover:bg-amber-100 text-amber-950 transition-all cursor-pointer text-start disabled:opacity-60"
            >
              <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                <HardDriveDownload className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black leading-tight">
                  {tr('حفظ على فلاشة / مجلد', 'Save to USB / Folder')}
                </div>
                <div className="text-[11px] font-bold text-amber-900/80 mt-0.5">
                  {tr('اختيار الفلاشة (USB) أو سطح المكتب', 'Choose USB drive or any folder')}
                </div>
              </div>
            </button>

            {/* معاينة الـ PDF */}
            <button
              type="button"
              onClick={() => void handlePreviewPdf()}
              disabled={busyAction !== null}
              className="group flex items-center gap-3 p-3.5 rounded-2xl border border-indigo-200 bg-indigo-50/80 hover:bg-indigo-100 text-indigo-950 transition-all cursor-pointer text-start disabled:opacity-60"
            >
              <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Eye className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black leading-tight">
                  {tr('معاينة ملف الـ PDF', 'Preview PDF File')}
                </div>
                <div className="text-[11px] font-bold text-indigo-900/80 mt-0.5">
                  {tr('افتح الورقة للتأكد من شكلها الآن', 'Open the exported PDF right now')}
                </div>
              </div>
            </button>
          </div>

          {/* أزرار سريعة إضافية في الأسفل */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => void handleCopyFile()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
              >
                {copiedRecently ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>{copiedRecently ? tr('تم نسخ الملف ✓', 'File Copied ✓') : tr('نسخ الملف', 'Copy File')}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleOpenFolder()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
              >
                <FolderOpen className="w-3.5 h-3.5 text-slate-500" />
                <span>{tr('فتح المجلد', 'Open Folder')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black cursor-pointer transition-colors"
            >
              {tr('إغلاق', 'Close')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
