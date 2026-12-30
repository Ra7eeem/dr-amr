'use client';

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  Edit2,
  Trash2,
  Pill,
  Printer,
  FileText,
  FileCheck,
  ExternalLink,
  X,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppLocale } from '@/shared/hooks/use-app-locale';
import { setActiveHeaderPatient } from '@/shared/utils/active-patient-header';
import { getClinicTodayDate } from '@/shared/utils/clinic-date';
import { PrintablePrescriptionSlip } from '@/features/examination/components/prescription-view';
import { usePrescriptionLayout } from '@/features/examination/hooks/use-prescription-layout';
import { PrescriptionLayoutPanel } from '@/features/examination/components/prescription-layout-panel';
import { useSonarWatcher, SonarWatchFile } from '@/features/examination/hooks/use-sonar-watcher';
import { SonarSharingGalleryModal } from '@/features/examination/components/sonar-sharing-gallery-modal';
import {
  encodeFrameUrlsToWebmBlob,
  compressImageBlobToJpegIfNeeded,
  isDicomBrowserFile,
  convertBrowserDicomFile,
} from '@/features/examination/utils/dicom-browser-utils';
import {
  addPatientAttachmentsAction,
  deletePatientAttachmentAction,
} from '../apis/patient.action';
import { PatientDetails, Patient, PatientAttachmentItem } from '../types/patient';
import { PatientHeroBanner } from './patient-hero-banner';
import { PatientMetricCards } from './patient-metric-cards';
import { PatientPersonalInfoCard } from './patient-personal-info-card';
import { PatientMedicalHistoryCard } from './patient-medical-history-card';
import { PatientAttachmentsCard } from './patient-attachments-card';
import { PatientVisitsTable } from './patient-visits-table';
import { PatientNotesCard } from './patient-notes-card';
import { PatientPaymentsTab } from './patient-payments-tab';
import { PatientAttachmentsTab } from './patient-attachments-tab';
import { DeletePatientModal } from './delete-patient-modal';
import { EditPatientModal } from './edit-patient-modal';

interface PatientProfileViewProps {
  details: PatientDetails;
}

type TabType = 'visits' | 'prescriptions' | 'payments' | 'attachments' | 'notes';

export function PatientProfileView({ details }: PatientProfileViewProps) {
  const { isAr, dir, tr } = useAppLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [activeTab, setActiveTab] = useState<TabType>('visits');
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isSonarGalleryOpen, setIsSonarGalleryOpen] = useState(false);
  const [isUploadingManual, setIsUploadingManual] = useState(false);
  const [liveAttachments, setLiveAttachments] = useState<PatientAttachmentItem[]>(
    details.attachments || []
  );

  useEffect(() => {
    setLiveAttachments(details.attachments || []);
  }, [details.attachments]);

  const patientFullName = String(details?.patient?.fullName || '').trim();
  const patientId = details?.patient?.id || '';

  const attachedSonarKeySet = useMemo(() => {
    const s = new Set<string>();
    for (const att of liveAttachments) {
      if (att.originalFileName) s.add(att.originalFileName);
      if (att.fileName) s.add(att.fileName);
    }
    return s;
  }, [liveAttachments]);

  const attachSonarFilesToPatientRef = useRef<
    ((files: SonarWatchFile[], deleteAfterAttach: boolean) => Promise<void>) | null
  >(null);

  const sonarWatcher = useSonarWatcher({
    suppressDefaultToast: true,
    onFileDetected: (file) => {
      const mediaLabel = file.kind === 'video' ? 'فيديو سونار جديد' : 'صورة سونار جديدة';
      toast.success(
        `📡 وصل ${mediaLabel} — هل تريد حفظه باسم "${patientFullName || 'المريض'}"؟`,
        {
          duration: 10000,
          action: {
            label: 'حفظ في ملف المريض ✓',
            onClick: () => {
              void attachSonarFilesToPatientRef.current?.([file], false);
            },
          },
        }
      );
    },
  });

  const handleAttachSonarFilesToPatient = useCallback(
    async (files: SonarWatchFile[], deleteAfterAttach: boolean) => {
      if (!patientId || files.length === 0) return;
      const todayDate = getClinicTodayDate();
      const uploadedToSave: Array<{
        id?: string;
        fileName: string;
        originalFileName?: string;
        fileSize: number;
        mimeType: string;
        url: string;
        category: string;
      }> = [];
      const uploadedSharingKeys: string[] = [];

      for (const file of files) {
        try {
          let uploadBlob: Blob;
          let uploadMime = file.mimeType || 'application/octet-stream';
          let uploadName = file.name;
          let uploadExt = file.ext || '';

          if (file.isDicomCine && file.dicomCineFrames && file.dicomCineFrames.length > 1) {
            toast.info('جاري تحويل فيديو السونار (DICOM) إلى فيديو قياسي...', { duration: 2500 });
            const encoded = await encodeFrameUrlsToWebmBlob(
              file.dicomCineFrames,
              file.dicomCineFps || 15
            );
            uploadBlob = encoded.blob;
            uploadMime = encoded.mimeType;
            uploadExt = encoded.ext;
            uploadName = file.name.replace(/\.[^.]+$/, '') + encoded.ext;
          } else {
            const localResp = await fetch(file.streamUrl);
            if (!localResp.ok) throw new Error('تعذر قراءة الملف من مجلد السونار');
            const rawBlob = await localResp.blob();
            if (file.kind === 'image') {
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
              'x-visit-date': todayDate,
              ...(patientFullName
                ? { 'x-patient-name': encodeURIComponent(patientFullName) }
                : {}),
              'content-type': uploadMime,
            },
            body: uploadBlob,
          });
          const data = await res.json();
          if (!res.ok || !data?.status || !data?.payload?.attachment) {
            throw new Error(data?.message || `فشل رفع ${file.name}`);
          }
          const att = data.payload.attachment;
          uploadedToSave.push({
            id: att.id,
            fileName:
              att.fileName ||
              (patientFullName ? `${patientFullName} - ${todayDate}${uploadExt}` : uploadName),
            originalFileName: file.name,
            fileSize: att.fileSize || uploadBlob.size,
            mimeType: att.mimeType || uploadMime,
            url: att.url,
            category: 'sonar',
          });
          uploadedSharingKeys.push(file.relPath || file.name);
          sonarWatcher.markSeen(file.name);
        } catch (err: any) {
          toast.error(err?.message || `حدث خطأ أثناء حفظ ${file.name}`);
        }
      }

      if (uploadedToSave.length > 0) {
        const saveRes = await addPatientAttachmentsAction(patientId, uploadedToSave);
        if (saveRes.status && saveRes.payload?.attachments) {
          const newlyAdded: PatientAttachmentItem[] = saveRes.payload.attachments.map((a: any) => ({
            id: String(a.id || a._id),
            fileName: a.fileName,
            originalFileName: a.originalFileName,
            fileSize: Number(a.fileSize || 0),
            mimeType: a.mimeType,
            url: a.url,
            category: a.category || 'sonar',
            source: 'patient',
            uploadedAt: a.uploadedAt ? new Date(a.uploadedAt).toISOString() : new Date().toISOString(),
          }));
          setLiveAttachments((prev) => [...newlyAdded, ...prev]);
          toast.success(
            newlyAdded.length === 1
              ? `تم حفظ الصورة دائماً باسم "${newlyAdded[0].fileName}" ✓`
              : `تم حفظ ${newlyAdded.length} ملفات دائماً باسم "${patientFullName}" ✓`
          );
          if (deleteAfterAttach && uploadedSharingKeys.length > 0) {
            await sonarWatcher.deleteFilesFromSharing(uploadedSharingKeys);
          }
          router.refresh();
        } else {
          toast.error(saveRes.message || 'تم رفع الملف ولكن تعذر ربطه بملف المريض');
        }
      }
    },
    [patientId, patientFullName, router, sonarWatcher]
  );

  attachSonarFilesToPatientRef.current = handleAttachSonarFilesToPatient;

  const handleUploadManualFilesToPatient = useCallback(
    async (files: FileList) => {
      if (!patientId || !files || files.length === 0) return;
      setIsUploadingManual(true);
      const todayDate = getClinicTodayDate();
      const uploadedToSave: Array<{
        id?: string;
        fileName: string;
        originalFileName?: string;
        fileSize: number;
        mimeType: string;
        url: string;
        category: string;
      }> = [];

      try {
        for (const rawFile of Array.from(files)) {
          let uploadBody: Blob = rawFile;
          let uploadName = rawFile.name;
          let uploadMime = rawFile.type || 'application/octet-stream';
          const dotIdx = rawFile.name.lastIndexOf('.');
          let fileExt = dotIdx >= 0 ? rawFile.name.slice(dotIdx) : '';
          let isVideo =
            rawFile.type.startsWith('video/') ||
            /\.(mp4|webm|mov|avi|mkv|m4v)$/i.test(rawFile.name);

          if (await isDicomBrowserFile(rawFile)) {
            toast.info(`جاري تحويل ملف DICOM (${rawFile.name}) تلقائياً...`, { duration: 2500 });
            const converted = await convertBrowserDicomFile(rawFile);
            uploadBody = converted.blob;
            uploadName = converted.fileName;
            uploadMime = converted.mimeType;
            fileExt = converted.ext;
            isVideo = converted.kind === 'video';
          }

          if (!isVideo && !uploadMime.includes('pdf')) {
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
              'x-visit-date': todayDate,
              ...(patientFullName
                ? { 'x-patient-name': encodeURIComponent(patientFullName) }
                : {}),
              'content-type': uploadMime,
            },
            body: uploadBody,
          });
          const data = await res.json();
          if (res.ok && data?.status && data?.payload?.attachment) {
            const att = data.payload.attachment;
            uploadedToSave.push({
              id: att.id,
              fileName:
                att.fileName ||
                (patientFullName ? `${patientFullName} - ${todayDate}${fileExt}` : uploadName),
              originalFileName: rawFile.name,
              fileSize: att.fileSize || uploadBody.size,
              mimeType: att.mimeType || uploadMime,
              url: att.url,
              category: 'sonar',
            });
          } else {
            toast.error(data?.message || `فشل رفع ${rawFile.name}`);
          }
        }

        if (uploadedToSave.length > 0) {
          const saveRes = await addPatientAttachmentsAction(patientId, uploadedToSave);
          if (saveRes.status && saveRes.payload?.attachments) {
            const newlyAdded: PatientAttachmentItem[] = saveRes.payload.attachments.map((a: any) => ({
              id: String(a.id || a._id),
              fileName: a.fileName,
              originalFileName: a.originalFileName,
              fileSize: Number(a.fileSize || 0),
              mimeType: a.mimeType,
              url: a.url,
              category: a.category || 'sonar',
              source: 'patient',
              uploadedAt: a.uploadedAt ? new Date(a.uploadedAt).toISOString() : new Date().toISOString(),
            }));
            setLiveAttachments((prev) => [...newlyAdded, ...prev]);
            toast.success(
              newlyAdded.length === 1
                ? `تم حفظ الملف دائماً باسم "${newlyAdded[0].fileName}" ✓`
                : `تم حفظ ${newlyAdded.length} ملفات دائماً باسم المريض ✓`
            );
            router.refresh();
          }
        }
      } catch (err: any) {
        toast.error(err?.message || 'حدث خطأ أثناء رفع الملف');
      } finally {
        setIsUploadingManual(false);
      }
    },
    [patientId, patientFullName, router]
  );

  const handleDeletePatientAttachment = useCallback(
    async (attachmentId: string) => {
      if (!patientId) return;
      const res = await deletePatientAttachmentAction(patientId, attachmentId);
      if (res.status) {
        setLiveAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
        toast.success('تم حذف المرفق من ملف المريض ✓');
        router.refresh();
      } else {
        toast.error(res.message || 'تعذر حذف المرفق');
      }
    },
    [patientId, router]
  );

  // تعيين عنوان النافذة والـ Header العلوي باسم المريض لضمان وضوح النافذة المنفصلة للطبيب
  useEffect(() => {
    const patientName = details?.patient?.fullName;
    if (patientName && typeof document !== 'undefined') {
      document.title = `ملف المريض: ${patientName} · ميدورا (Medora)`;
    }
    if (patientName) {
      setActiveHeaderPatient({
        name: patientName,
        id: details.patient.id,
        fileNumber: details.patient.fileNumber || undefined,
        phone: details.patient.phone || undefined,
      });
    }
    return () => {
      setActiveHeaderPatient(null);
    };
  }, [details?.patient?.fullName, details?.patient?.id, details?.patient?.fileNumber, details?.patient?.phone]);

  // حالة الروشتات المطوية (افتراضياً مفتوحة - open by default)
  const [collapsedRxIds, setCollapsedRxIds] = useState<Record<string, boolean>>({});

  // إعدادات الطباعة
  const rxLayoutHook = usePrescriptionLayout();
  const [showLayoutPanel, setShowLayoutPanel] = useState(false);

  const toggleRxCollapse = (id: string) => {
    setCollapsedRxIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // ترتيب الروشتات من الأحدث إلى الأقدم + dedup بآخر نسخة لكل زيارة (Newest First)
  const sortedPrescriptions = useMemo(() => {
    if (!details.prescriptions || !Array.isArray(details.prescriptions)) return [];
    // الاحتفاظ بأعلى versionNumber لكل visitId كطبقة أمان ثانية
    const latestByVisit = new Map<string, any>();
    for (const rx of details.prescriptions) {
      const key = (rx as any).visitId || (rx as any).id;
      const existing = latestByVisit.get(key);
      if (!existing || ((rx as any).versionNumber ?? 1) > ((existing as any).versionNumber ?? 1)) {
        latestByVisit.set(key, rx);
      }
    }
    return [...latestByVisit.values()].sort((a: any, b: any) => {
      const dateA = new Date((a as any).visitDate || a.createdAt || 0).getTime();
      const dateB = new Date((b as any).visitDate || b.createdAt || 0).getTime();
      return dateB - dateA;
    });
  }, [details.prescriptions]);

  // حالة مودال معاينة وطباعة الروشتة المباشرة
  const [previewRx, setPreviewRx] = useState<{
    rx: any;
    mode: 'full' | 'plain';
  } | null>(null);

  // R2: layout override للطباعة — يُمرَّر من الـ panel مع الـ layout الحالي
  const [printLayoutOverride, setPrintLayoutOverride] = useState<import('@/features/examination/hooks/use-prescription-layout').RxLayout | undefined>(undefined);

  const handlePrintSelectedRx = (mode: 'full' | 'plain', layoutOverride?: import('@/features/examination/hooks/use-prescription-layout').RxLayout) => {
    if (!previewRx) return;
    // flushSync يضمن تحديث الـ DOM قبل window.print()
    flushSync(() => {
      setPreviewRx({ ...previewRx, mode });
      setPrintLayoutOverride(layoutOverride ?? rxLayoutHook.layout);
    });
    window.print();
  };

  const handleOpenRxFromVisit = (visitId?: string | null, appointmentId?: string) => {
    const found = details.prescriptions?.find(
      (rx: any) =>
        (appointmentId && rx.appointmentId === appointmentId) ||
        (visitId && rx.visitId === visitId) ||
        (appointmentId && rx.id === appointmentId)
    );
    if (found) {
      setPreviewRx({ rx: found, mode: 'full' });
    } else if (appointmentId) {
      router.push(`/dashboard/examination/${appointmentId}?tab=prescription`);
    }
  };

  const backUrl = pathname?.includes('view-patients') ? '/dashboard/view-patients' : '/dashboard/patients';

  const patient = details.patient;
  const patientAsItem: Patient = {
    id: patient.id,
    fullName: patient.fullName,
    phone: patient.phone,
    gender: patient.gender,
    age: patient.age,
    ageMonths: (patient as any).ageMonths || undefined,
    dateOfBirth: patient.dateOfBirth || undefined,
    address: patient.address || undefined,
    occupation: patient.occupation || undefined,
    chronicConditions: patient.chronicConditions,
  };

  const tabs: Array<{ id: TabType; label: string }> = [
    {
      id: 'visits',
      label: tr(
        `الزيارات (${details.previousAppointments?.length || 0})`,
        `Visits (${details.previousAppointments?.length || 0})`
      ),
    },
    {
      id: 'prescriptions',
      label: tr(
        `الروشتات الطبية (${details.prescriptions?.length || 0})`,
        `Prescriptions (${details.prescriptions?.length || 0})`
      ),
    },
    { id: 'payments', label: tr('المدفوعات', 'Payments') },
    {
      id: 'attachments',
      label: tr(
        `المرفقات (${liveAttachments.length})`,
        `Attachments (${liveAttachments.length})`
      ),
    },
    { id: 'notes', label: tr('ملاحظات', 'Notes') },
  ];

  const previewExamData = previewRx ? {
    fileNo: (patient as any)?.fileNumber || details.patient.id?.slice(0, 8),
    date: (previewRx.rx as any).visitDate || (previewRx.rx.createdAt ? new Date(previewRx.rx.createdAt).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10)),
    diagnosis: (previewRx.rx as any).diagnosis || '',
    treatmentNotes: previewRx.rx.notes || '',
    prescriptionItems: (previewRx.rx.items || []).map((it: any) => ({
      id: it.id || Math.random().toString(),
      drugName: it.drugName,
      form: it.form || 'Tablet',
      concentration: it.concentration || '',
      dose: it.dose || '',
      frequency: it.frequency || '',
      duration: it.duration || '',
      instructions: it.instructions || '',
    })),
    followUpDate: (previewRx.rx as any).followUpDate || '',
  } as any : null;

  return (
    <>
      <div className={`space-y-6 select-none ${previewRx ? 'print:hidden' : ''}`} dir={dir}>
      {/* 1. الشريط العلوي: العودة للمرضى + أزرار الإجراءات */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
        {/* أزرار الإجراءات على اليسار */}
        <div className="flex items-center gap-2 flex-wrap">
          <Link
            href={`/dashboard/appointments/new?patientId=${patient.id}`}
            className="h-10 px-4 rounded-xl bg-[#0B7B5E] hover:bg-[#09634C] active:scale-95 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>{tr('حجز جديد', 'New Booking')}</span>
          </Link>

          {details.previousAppointments && details.previousAppointments[0] && (
            <Link
              href={`/dashboard/examination/${details.previousAppointments[0].id}`}
              className="h-10 px-3.5 rounded-xl border border-[#D0E5DC] bg-[#E3F5EE]/80 hover:bg-[#E3F5EE] text-[#0B7B5E] font-bold text-xs shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              title={tr('فتح استمارة كشف المريض الكاملة', 'Open full patient examination form')}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{tr('استمارة الكشف 📋', 'Examination Form 📋')}</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setIsEditOpen(true)}
            className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Edit2 className="w-3.5 h-3.5 text-slate-400" />
            <span>{tr('تعديل البيانات', 'Edit Details')}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsDeleteOpen(true)}
            className="h-10 px-3.5 rounded-xl border border-rose-200 bg-[#FFF5F5] hover:bg-rose-100 text-[#E11D48] font-bold text-xs shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 text-[#E11D48]" />
            <span>{tr('حذف', 'Delete')}</span>
          </button>
        </div>

        {/* زر العودة للمرضى على اليمين */}
        <Link
          href={backUrl}
          className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-2xs transition-all inline-flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          {!isAr && <ArrowLeft className="w-4 h-4 text-slate-400" />}
          <span>{tr('العودة للمرضى', 'Back to Patients')}</span>
          {isAr && <ArrowRight className="w-4 h-4 text-slate-400" />}
        </Link>
      </div>

      {/* 2. بطاقة معلومات المريض الرئيسية (Hero Banner) */}
      <PatientHeroBanner details={details} />

      {/* 3. بطاقات الإحصائيات الأربع (KPI Metrics) */}
      <PatientMetricCards details={details} />

      {/* 4. التقسيم الرئيسي (عمودين متوازيين) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* العمود الأيمن (البيانات الشخصية والطبية والمرفقات) */}
        <div className="lg:col-span-4 space-y-5">
          <PatientPersonalInfoCard details={details} />
          <PatientMedicalHistoryCard details={details} />
          <PatientAttachmentsCard
            details={details}
            attachments={liveAttachments}
            onOpenSonarGallery={
              sonarWatcher.isElectronAvailable
                ? () => setIsSonarGalleryOpen(true)
                : undefined
            }
            sonarFilesCount={sonarWatcher.state.files.length}
          />
        </div>

        {/* العمود الأيسر (التبويبات وجدول الزيارات والملاحظات) */}
        <div className="lg:col-span-8 space-y-5">
          {/* بطاقة التبويبات والمحتوى */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-xs overflow-hidden">
            {/* شريط ألسنة التبويب */}
            <div className="flex items-center gap-4 px-6 pt-4 border-b border-slate-100 overflow-x-auto scrollbar-none">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`pb-3 font-bold text-xs transition-all cursor-pointer whitespace-nowrap relative ${
                      isActive
                        ? 'text-[#0B7B5E] font-black'
                        : 'text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {isActive && (
                      <span className="absolute bottom-0 inset-x-0 h-0.5 bg-[#0B7B5E] rounded-full" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* محتوى التبويب */}
            <div className="p-4 sm:p-5">
              {activeTab === 'visits' && (
                <PatientVisitsTable
                  visits={details.previousAppointments || []}
                  onViewPrescription={handleOpenRxFromVisit}
                />
              )}

              {activeTab === 'prescriptions' && (
                <div className="space-y-4">
                  {sortedPrescriptions.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 text-xs bg-slate-50/50 rounded-2xl">
                      {tr(
                        'لا توجد روشتات علاجية مسجلة سابقة لهذا المريض',
                        'No previous prescriptions recorded for this patient'
                      )}
                    </div>
                  ) : (
                    sortedPrescriptions.map((rx, idx) => {
                      const rxKey = String(rx.id || (rx as any)._id || idx);
                      const isCollapsed = Boolean(collapsedRxIds[rxKey]);
                      const rxNumber = sortedPrescriptions.length - idx;
                      const visitDateStr =
                        (rx as any).visitDate ||
                        (rx.createdAt
                          ? new Date(rx.createdAt).toISOString().slice(0, 10)
                          : '—');
                      const items = rx.items || [];

                      return (
                        <div
                          key={rxKey}
                          className="bg-white border-2 border-slate-100 hover:border-[#D0E5DC] rounded-2xl shadow-xs transition-all overflow-hidden"
                        >
                          {/* رأس الروشتة القابل للطي (Accordion Header - افتراضياً مفتوح) */}
                          <div
                            onClick={() => toggleRxCollapse(rxKey)}
                            className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-slate-50/60 to-white hover:bg-slate-50 cursor-pointer select-none transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              {/* أيقونة الطي والتوسيع الدائرية */}
                              <div
                                className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all ${
                                  isCollapsed
                                    ? 'bg-slate-100 text-slate-400'
                                    : 'bg-[#E3F5EE] text-[#0B7B5E]'
                                }`}
                              >
                                <ChevronDown
                                  className={`w-4 h-4 transition-transform duration-200 ${
                                    isCollapsed ? (isAr ? 'rotate-90' : '-rotate-90') : 'rotate-0'
                                  }`}
                                />
                              </div>

                              <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="font-black text-sm text-[#074C3A]">
                                    {tr(`روشتة علاجية #${rxNumber}`, `Prescription #${rxNumber}`)}
                                  </h4>
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E3F5EE] text-[#0B7B5E] font-bold text-[11px] border border-[#D0E5DC]">
                                    <span>{tr('تاريخ الزيارة:', 'Visit Date:')}</span>
                                    <strong className="font-mono" dir="ltr">
                                      {visitDateStr}
                                    </strong>
                                  </span>
                                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                    {tr(`${items.length} أدوية`, `${items.length} drugs`)}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 font-bold">
                                  {tr('الطبيب المعالج:', 'Attending Doctor:')}{' '}
                                  <strong className="text-slate-700">
                                    {rx.doctorName || tr('د. عمرو', 'Dr. Amr')}
                                  </strong>
                                  {(rx as any).diagnosis && (
                                    <span className="ms-2 text-slate-600">
                                      {tr('· التشخيص:', '· Diagnosis:')}{' '}
                                      <strong className="text-[#074C3A]">{(rx as any).diagnosis}</strong>
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>

                            {/* أزرار الإجراءات */}
                            <div
                              className="flex items-center gap-2 self-end sm:self-auto"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => setPreviewRx({ rx, mode: 'full' })}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0B7B5E] hover:bg-[#09634C] active:scale-95 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>{tr('طباعة ومعاينة الروشتة', 'Print & Preview Rx')}</span>
                              </button>
                              {((rx as any).appointmentId || rx.visitId) && (
                                <Link
                                  href={`/dashboard/examination/${(rx as any).appointmentId || rx.visitId}?tab=prescription`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all cursor-pointer"
                                  title={tr('فتح ملف الكشف بالكامل', 'Open full examination file')}
                                >
                                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                                  <span>{tr('الكشف', 'Examination')}</span>
                                </Link>
                              )}
                            </div>
                          </div>

                          {/* جسم الروشتة (جدول الأدوية والملاحظات - يفتح افتراضياً) */}
                          {!isCollapsed && (
                            <div className="p-4 sm:p-5 pt-0 space-y-3 border-t border-slate-100">
                              <div className="overflow-x-auto rounded-xl border border-slate-100">
                                <table className="w-full text-start text-xs border-collapse">
                                  <thead>
                                    <tr className="bg-slate-50 text-slate-600 font-black border-b border-slate-200/80">
                                      <th className="py-2.5 px-3 text-center w-10">#</th>
                                      <th className="py-2.5 px-3 text-start">{tr('اسم الدواء', 'Medication')}</th>
                                      <th className="py-2.5 px-3 text-center">{tr('النوع (Form)', 'Form')}</th>
                                      <th className="py-2.5 px-3 text-center">{tr('التركيز', 'Strength')}</th>
                                      <th className="py-2.5 px-3 text-center">{tr('الجرعة', 'Dose')}</th>
                                      <th className="py-2.5 px-3 text-center">{tr('التكرار', 'Frequency')}</th>
                                      <th className="py-2.5 px-3 text-center">{tr('المدة', 'Duration')}</th>
                                      <th className="py-2.5 px-3 text-start">{tr('التعليمات', 'Instructions')}</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 font-medium">
                                    {items.length === 0 ? (
                                      <tr>
                                        <td colSpan={8} className="py-4 text-center text-slate-400 text-xs">
                                          {tr('لا توجد أدوية مسجلة في هذه الروشتة', 'No medications recorded in this prescription')}
                                        </td>
                                      </tr>
                                    ) : (
                                      items.map((item: any, i: number) => (
                                        <tr key={item.id || i} className="hover:bg-slate-50/70 transition-colors">
                                          <td className="py-2.5 px-3 text-center font-bold text-slate-400 font-mono text-[11px]">{i + 1}</td>
                                          <td className="py-2.5 px-3 font-black text-[#074C3A] font-mono text-sm">{item.drugName}</td>
                                          <td className="py-2.5 px-3 text-center text-slate-700 font-bold">{item.form || '—'}</td>
                                          <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-800">{item.concentration || '—'}</td>
                                          <td className="py-2.5 px-3 text-center font-bold text-slate-700">{item.dose || '—'}</td>
                                          <td className="py-2.5 px-3 text-center text-slate-600">{item.frequency || '—'}</td>
                                          <td className="py-2.5 px-3 text-center text-slate-600">{item.duration || '—'}</td>
                                          <td className="py-2.5 px-3 text-slate-600 font-bold">{item.instructions || '—'}</td>
                                        </tr>
                                      ))
                                    )}
                                  </tbody>
                                </table>
                              </div>

                              {rx.notes && (
                                <div className="bg-slate-50 p-3 rounded-xl text-xs text-slate-600 border border-slate-100">
                                  <span className="font-black text-slate-800">{tr('ملاحظات الطبيب: ', 'Doctor Notes: ')}</span>
                                  <span>{rx.notes}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {activeTab === 'payments' && (
                <PatientPaymentsTab details={details} />
              )}

              {activeTab === 'attachments' && (
                <PatientAttachmentsTab
                  details={details}
                  attachments={liveAttachments}
                  onOpenSonarGallery={
                    sonarWatcher.isElectronAvailable
                      ? () => setIsSonarGalleryOpen(true)
                      : undefined
                  }
                  sonarFilesCount={sonarWatcher.state.files.length}
                  onUploadManualFiles={handleUploadManualFilesToPatient}
                  isUploadingManual={isUploadingManual}
                  onDeleteAttachment={handleDeletePatientAttachment}
                />
              )}

              {activeTab === 'notes' && (
                <div className="p-6 text-center text-xs text-slate-400 space-y-1">
                  <p className="font-bold text-slate-600">
                    {tr('ملاحظات المريض السريرية والإدارية', 'Patient Clinical & Administrative Notes')}
                  </p>
                  <p>
                    {tr(
                      'يمكنك إضافة واستعراض كافة ملاحظات وتوجيهات الاستقبال والطبيب في قسم الملاحظات أدناه.',
                      'You can view and add clinical and administrative notes in the dedicated notes section below.'
                    )}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* قسم ملاحظات الطبيب والاستقبال */}
          <PatientNotesCard
            notes={details.notes}
            patientId={patient.id}
          />
        </div>
      </div>

      {/* مودال الحذف النهائي / الأرشفة */}
      <DeletePatientModal
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        patient={patientAsItem}
        onSuccess={() => router.push('/dashboard/patients')}
      />

      {/* مودال تعديل بيانات المريض */}
      <EditPatientModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        patient={patientAsItem}
      />

      {/* معرض مجلد السونار (Sharing) لاختيار وحفظ الصور باسم المريض */}
      {sonarWatcher.isElectronAvailable && (
        <SonarSharingGalleryModal
          open={isSonarGalleryOpen}
          onClose={() => setIsSonarGalleryOpen(false)}
          patientName={patientFullName}
          visitDate={getClinicTodayDate()}
          alreadyAttachedKeys={attachedSonarKeySet}
          watchState={sonarWatcher.state}
          isLoading={sonarWatcher.isLoading}
          onRefresh={sonarWatcher.refreshState}
          onSelectFolder={sonarWatcher.selectFolder}
          onOpenFolder={sonarWatcher.openFolderInExplorer}
          onAttachFiles={handleAttachSonarFilesToPatient}
          onDeleteFiles={sonarWatcher.deleteFilesFromSharing}
          onCleanupOld={sonarWatcher.cleanupOldSharingFiles}
        />
      )}
    </div>

      {/* مودال معاينة وطباعة الروشتة الطبية مباشرة دون مغادرة الصفحة */}
      {previewRx && previewExamData && (
        <div
          dir={dir}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs print:static print:p-0 print:m-0 print:bg-white print:block"
        >
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden print:max-h-none print:border-none print:shadow-none print:rounded-none">

            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50 print:hidden shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#E3F5EE] text-[#0B7B5E] flex items-center justify-center font-black text-lg">
                  ℞
                </div>
                <div>
                  <h3 className="font-black text-slate-800 text-base">
                    {tr('معاينة وطباعة الروشتة العلاجية', 'Preview & Print Prescription')}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {tr('المريض:', 'Patient:')}{' '}
                    <strong className="text-slate-700">{patient.fullName}</strong>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {/* زر إعدادات الطباعة */}
                <button
                  type="button"
                  onClick={() => setShowLayoutPanel((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                    showLayoutPanel
                      ? 'bg-[#E3F5EE] border-[#0B7B5E] text-[#074C3A]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span>⚙️</span>
                  <span>{tr('إعدادات الطباعة', 'Layout Settings')}</span>
                  {rxLayoutHook.isUsingTemp && (
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => { setPreviewRx(null); setShowLayoutPanel(false); }}
                  className="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-all cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Controls Bar */}
            <div className="px-6 py-3 bg-[#F0FDF8] border-b border-[#D0E5DC] flex flex-wrap items-center justify-between gap-3 print:hidden shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600">{tr('نمط الطباعة:', 'Print Mode:')}</span>
                <button
                  type="button"
                  onClick={() => setPreviewRx({ ...previewRx, mode: 'full' })}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    previewRx.mode === 'full' ? 'bg-[#0B7B5E] text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {tr('كاملة (مع ترويسة العيادة)', 'Full (with clinic header)')}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewRx({ ...previewRx, mode: 'plain' })}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    previewRx.mode === 'plain' ? 'bg-[#0B7B5E] text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {tr('أدوية فقط (للورق الجاهز)', 'Medications only (pre-printed paper)')}
                </button>
              </div>
              <button
                type="button"
                onClick={() => handlePrintSelectedRx(previewRx.mode)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B7B5E] hover:bg-[#09634C] active:scale-95 text-white font-black text-xs shadow-md transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4 stroke-[2.5]" />
                <span>{tr('طباعة الروشتة الآن', 'Print Prescription Now')}</span>
              </button>
            </div>

            {/* الجسم: معاينة + panel الإعدادات */}
            <div className="flex-1 min-h-0 flex overflow-hidden print:block">
              {/* Prescription Preview */}
              <div className="flex-1 overflow-y-auto p-6 bg-slate-100/60 print:overflow-visible print:p-0 print:bg-white">
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 max-w-2xl mx-auto print:border-none print:shadow-none print:p-0 print:max-w-none">
                  <PrintablePrescriptionSlip
                    examData={previewExamData}
                    patient={patient}
                    doctor={{
                      name: previewRx.rx.doctorName || tr('د. عمرو · باطنة وكلى', 'Dr. Amr · Internal Med & Nephrology'),
                      phone: '01018566478',
                    }}
                    printMode={previewRx.mode}
                    layout={printLayoutOverride ?? rxLayoutHook.layout}
                  />
                </div>
              </div>

              {/* Panel الإعدادات */}
              {showLayoutPanel && (
                <div className="w-72 shrink-0 border-r border-slate-200 overflow-hidden flex flex-col bg-white print:hidden">
                  <PrescriptionLayoutPanel
                    layout={rxLayoutHook.layout}
                    isUsingTemp={rxLayoutHook.isUsingTemp}
                    onFieldChange={rxLayoutHook.setField}
                    onSavePersistent={() => rxLayoutHook.savePersistent()}
                    onStartOneTime={rxLayoutHook.startOneTime}
                    onCancelOneTime={rxLayoutHook.cancelOneTime}
                    onPromoteToPersistent={rxLayoutHook.promoteOneTimeToPersistent}
                    onResetDefaults={rxLayoutHook.resetToDefaults}
                    onPrintNow={() => {
                      if (!previewRx) return;
                      // R4: احفظ الـ layout قبل cancelOneTime
                      const currentLayout = rxLayoutHook.layout;
                      if (rxLayoutHook.isUsingTemp) rxLayoutHook.cancelOneTime();
                      setShowLayoutPanel(false);
                      // R2: مرر layout مباشرةً — flushSync داخل handlePrintSelectedRx
                      handlePrintSelectedRx(previewRx.mode, currentLayout);
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

