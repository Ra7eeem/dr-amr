'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Clock,
  User,
  Calendar,
  Search,
  Plus,
  ShieldCheck,
  UserPlus,
  FileText,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { TableAppointmentsRowActions } from './table-appointments-row-actions';
import { useAppLocale } from '@/shared/hooks/use-app-locale';
import { getClinicRealtimeConnectionState } from '@/shared/utils/clinic-realtime-bus';
import { formatDoctorName, getAppointmentTypeLabel } from '../constants/booking.constant';

export interface TodayWaitingPatient {
  id: string;
  queueNumber: number;
  patientId: string;
  patientName: string;
  patientPhone: string;
  patientAge?: number;
  fileNumber?: string;
  patientFileNumber?: string;
  doctorName?: string;
  type: string;
  source: string;
  status: string;
  waitingMinutes: number | null;
  isExempt: boolean;
  isFullyPaid: boolean;
  remainingAmount: number;
  discount: number;
  totalAmount?: number;
  paidAmount?: number;
  bpSystolic?: string;
  bpDiastolic?: string;
}

interface ReceptionQueueSearchTableProps {
  initialPatients: TodayWaitingPatient[];
  doctorId?: string;
  translations: {
    number: string;
    patient: string;
    doctor: string;
    appointmentType: string;
    status: string;
    waitingDuration: string;
    financialStatus: string;
    actions: string;
    checkup: string;
    consultation: string;
    inCheckup: string;
    pendingCheckout: string;
    waiting: string;
    exempt: string;
    paidInFull: string;
    partiallyPaid: string;
    unpaid: string;
    remaining: string;
    minutes: string;
  };
}

export function ReceptionQueueSearchTable({
  initialPatients,
  doctorId,
  translations: t,
}: ReceptionQueueSearchTableProps) {
  const { isAr, dir, tr } = useAppLocale();
  const [patients, setPatients] = useState<TodayWaitingPatient[]>(initialPatients);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearchingExternal, setIsSearchingExternal] = useState(false);
  const [activeTab, setActiveTab] = useState<'ALL' | 'WAITING' | 'COMPLETED'>('ALL');

  // مزامنة القائمة مباشرة عند تغير initialPatients من السيرفر
  useEffect(() => {
    setPatients(initialPatients);
  }, [initialPatients]);

  // تحديث فوري لشاشة الاستقبال عند خروج المريض من الكشف أو تغير أي حالة (0ms optimistic + client fetch + 5s safety sync)
  useEffect(() => {
    let isMounted = true;
    let lastSyncAt = 0;
    let isSyncing = false;
    const syncQueueNow = async (force = false) => {
      const now = Date.now();
      if (isSyncing || (!force && now - lastSyncAt < 400)) return;
      isSyncing = true;
      lastSyncAt = now;
      try {
        const params = new URLSearchParams({ includeCompleted: 'true' });
        if (doctorId && doctorId !== 'all') params.set('doctorId', doctorId);
        const res = await fetch(`/api/queue/today?${params.toString()}`, {
          cache: 'no-store',
        });
        if (!res.ok || !isMounted) return;
        const data = await res.json();
        const freshList = Array.isArray(data?.payload)
          ? data.payload
          : Array.isArray(data?.data)
          ? data.data
          : null;
        if (freshList && isMounted) {
          setPatients(freshList);
        }
      } catch {
        // ignore network hiccup; next trigger retries
      } finally {
        isSyncing = false;
      }
    };

    const handleQueueChanged = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (detail?.appointmentId && detail?.status) {
        setPatients((prev) =>
          prev.map((p) =>
            p.id === detail.appointmentId ? { ...p, status: detail.status } : p
          )
        );
      }
      void syncQueueNow(true);
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void syncQueueNow();
      }
    };

    const handleWindowFocus = () => {
      void syncQueueNow();
    };

    window.addEventListener('clinic:queue-changed', handleQueueChanged);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    let lastPollAt = Date.now();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const intervalMs =
        getClinicRealtimeConnectionState() === 'connected' ? 90_000 : 15_000;
      if (Date.now() - lastPollAt >= intervalMs) {
        lastPollAt = Date.now();
        void syncQueueNow();
      }
    }, 15_000);

    return () => {
      isMounted = false;
      window.removeEventListener('clinic:queue-changed', handleQueueChanged);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      clearInterval(timer);
    };
  }, [doctorId]);

  // فصل وترتيب قائمة اليوم: شاشة العرض الموحدة (النشطين أولاً ثم المكتملين)، الانتظار، والمكتملين
  const { allList, waitingList, completedList } = useMemo(() => {
    const active = patients.filter((p) => p.status !== 'COMPLETED');
    const done = patients.filter((p) => p.status === 'COMPLETED');

    const waiting: TodayWaitingPatient[] = [];
    const completed: TodayWaitingPatient[] = [];

    patients.forEach((p) => {
      const isCompleted = p.status === 'COMPLETED';
      if (isCompleted) {
        completed.push(p);
      } else {
        waiting.push(p);
      }
    });

    return { allList: [...active, ...done], waitingList: waiting, completedList: completed };
  }, [patients]);

  // القائمة المحددة حسب التبويب النشط
  const currentList = activeTab === 'ALL' ? allList : activeTab === 'WAITING' ? waitingList : completedList;

  // فلترة القائمة المحلية بالبحث
  const filteredLocal = useMemo(() => {
    if (!searchTerm.trim()) return currentList;
    const term = searchTerm.trim().toLowerCase();
    return currentList.filter((p) => {
      const nameMatch = p.patientName?.toLowerCase().includes(term);
      const phoneMatch = p.patientPhone?.includes(term);
      const queueMatch = String(p.queueNumber).includes(term);
      const codeMatch = (p.fileNumber && p.fileNumber.toLowerCase().includes(term)) || ((p as any).patientFileNumber && (p as any).patientFileNumber.toLowerCase().includes(term));
      return nameMatch || phoneMatch || queueMatch || codeMatch;
    });
  }, [searchTerm, currentList]);

  // عرض القائمة المفلترة
  const visiblePatients = useMemo(() => {
    if (activeTab === 'WAITING') {
      return filteredLocal.slice(0, 15);
    }
    return filteredLocal;
  }, [activeTab, filteredLocal]);

  // إذا كان المستخدم في تبويب الانتظار وبحث عن مريض انتهى كشفه وغادر اليوم، نظهره له في قسم سريع للاسترجاع الفوري
  const matchedCompletedPatients = useMemo(() => {
    if (activeTab === 'COMPLETED' || !searchTerm.trim()) return [];
    const term = searchTerm.trim().toLowerCase();
    return completedList.filter((p) => {
      const nameMatch = p.patientName?.toLowerCase().includes(term);
      const phoneMatch = p.patientPhone?.includes(term);
      const queueMatch = String(p.queueNumber).includes(term);
      return nameMatch || phoneMatch || queueMatch;
    });
  }, [activeTab, searchTerm, completedList]);

  // البحث في كامل قاعدة بيانات العيادة مع إلغاء الطلبات المتكررة تلقائياً
  useEffect(() => {
    const term = searchTerm.trim();
    if (term.length < 2) {
      setSearchResults([]);
      setIsSearchingExternal(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setIsSearchingExternal(true);
      fetch(`/api/patients/search?q=${encodeURIComponent(term)}`, {
        signal: controller.signal,
      })
        .then((res) => res.json())
        .then((data) => {
          const rawList = Array.isArray(data)
            ? data
            : data?.payload && Array.isArray(data.payload)
            ? data.payload
            : [];

          // استبعاد المرضى الموجودين بالفعل في قائمة انتظار اليوم الحالية
          const localIds = new Set(patients.map((p) => p.patientId));
          const external = rawList.filter((p: any) => !localIds.has(p.id));
          setSearchResults(external.slice(0, 5));
        })
        .catch((err) => {
          if (err.name !== 'AbortError') {
            setSearchResults([]);
          }
        })
        .finally(() => setIsSearchingExternal(false));
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchTerm, patients]);

  return (
    <div className="space-y-3.5 select-none" dir={dir}>
      {/* 📑 شريط التحكم المتكامل: التبويبات + حقل البحث السريع + الإحصائية */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-2.5 sm:p-3 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          {/* التبويبات بنمط Segmented Control حديث وبسيط ومريح للعين */}
          <div className="inline-flex items-center p-1 bg-slate-100/80 rounded-xl gap-1 shrink-0 overflow-x-auto scrollbar-none">
            <button
              type="button"
              onClick={() => setActiveTab('ALL')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'ALL'
                  ? 'bg-white text-[#074C3A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{tr('الكل', 'All')}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10.5px] font-bold ${
                  activeTab === 'ALL' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-200/70 text-slate-600'
                }`}
              >
                {allList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('WAITING')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'WAITING'
                  ? 'bg-white text-[#074C3A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{tr('صالة الانتظار', 'Waiting Room')}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10.5px] font-bold ${
                  activeTab === 'WAITING' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-200/70 text-slate-600'
                }`}
              >
                {waitingList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('COMPLETED')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'COMPLETED'
                  ? 'bg-white text-[#074C3A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{tr('المكتملين والمغادرين', 'Completed')}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10.5px] font-bold ${
                  activeTab === 'COMPLETED' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-200/70 text-slate-600'
                }`}
              >
                {completedList.length}
              </span>
            </button>
          </div>

          {/* حقل البحث السريع المتجاوب وإحصائية الحالات */}
          <div className="flex items-center gap-2 flex-1 justify-end">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={tr(
                  'بحث بالاسم، الهاتف، أو كود الملف...',
                  'Search name, phone, or file #...'
                )}
                className="w-full h-8.5 ps-8 pe-7 rounded-xl border border-slate-200/90 bg-slate-50/70 text-xs font-bold text-slate-800 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#0B7B5E] focus:bg-white transition-all shadow-2xs"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="w-4 h-4 text-slate-400 hover:text-slate-600 absolute end-2 top-1/2 -translate-y-1/2 text-xs flex items-center justify-center cursor-pointer"
                >
                  ✕
                </button>
              )}
              {isSearchingExternal && (
                <Loader2 className="w-3 h-3 text-[#0B7B5E] animate-spin absolute end-2 top-1/2 -translate-y-1/2" />
              )}
            </div>

            <div className="shrink-0 text-xs font-bold text-slate-500 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center gap-1.5">
              <Calendar className="w-3 h-3 text-slate-400" />
              <span>{tr(`${visiblePatients.length} مريض`, `${visiblePatients.length} patients`)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ↩️ في حال البحث: عرض فوري لمرضى اليوم المكتملين المطابقين مع زر استرجاع الفلوس مباشرة */}
      {matchedCompletedPatients.length > 0 && (
        <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 space-y-2.5 animate-in fade-in-50">
          <div className="flex items-center justify-between text-xs font-black text-rose-950">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
              <span>
                {tr(
                  'مرضى اليوم المكتملين المطابقين للبحث (يمكنك استرجاع الفلوس مباشرة هنا):',
                  'Matching completed patients from today (you can issue a refund directly here):'
                )}
              </span>
            </span>
            <span className="text-[11px] font-bold text-rose-700">
              {tr(
                `${matchedCompletedPatients.length} مريض انتهى كشفه`,
                `${matchedCompletedPatients.length} completed`
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {matchedCompletedPatients.map((p) => (
              <div
                key={p.id}
                className="p-3 bg-white rounded-xl border border-rose-200 shadow-2xs flex flex-col justify-between gap-2 hover:border-rose-300 transition-all"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h4 className="font-black text-sm text-[#074C3A]">{p.patientName}</h4>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {tr(`مدفوع: ${p.paidAmount || 0} ج.م`, `Paid: ${p.paidAmount || 0} EGP`)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                    <span dir="ltr">{p.patientPhone || tr('بدون هاتف', 'No phone')}</span>
                    <span>• {formatDoctorName(p.doctorName, isAr)}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 font-medium">
                    {tr('تم الكشف والمغادرة', 'Examined & departed')}
                  </span>
                  <TableAppointmentsRowActions
                    appointmentId={p.id}
                    patientName={p.patientName}
                    status="COMPLETED"
                    hasRemaining={false}
                    remainingAmount={0}
                    totalAmount={p.totalAmount || 0}
                    paidAmount={p.paidAmount || 0}
                    doctorId={doctorId}
                    doctorName={p.doctorName}
                    type={p.type}
                    bpSystolic={p.bpSystolic}
                    bpDiastolic={p.bpDiastolic}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 🌟 نتائج البحث لمرضى مسجلين بالعيادة ولكنهم ليسوا في قائمة انتظار اليوم */}
      {searchTerm.trim().length >= 2 && searchResults.length > 0 && (
        <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 space-y-2.5 animate-in fade-in-50">
          <div className="flex items-center justify-between text-xs font-black text-[#074C3A]">
            <span className="flex items-center gap-1.5">
              <UserPlus className="w-4 h-4 text-[#0B7B5E]" />
              <span>
                {tr(
                  'نتائج البحث في سجل مرضى العيادة (غير مسجلين في انتظار اليوم):',
                  "Clinic patient registry results (not in today's queue):"
                )}
              </span>
            </span>
            <span className="text-[11px] font-bold text-emerald-700">
              {tr(`${searchResults.length} مريض`, `${searchResults.length} patients`)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {searchResults.map((p) => (
              <div
                key={p.id}
                className="p-3 bg-white rounded-xl border border-emerald-200/80 shadow-2xs flex flex-col justify-between gap-2 hover:border-[#0B7B5E] transition-all"
              >
                <div>
                  <h4 className="font-black text-sm text-[#074C3A]">
                    {p.fullName || p.name}
                  </h4>
                  <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                    <span dir="ltr">{p.phone || tr('بدون هاتف', 'No phone')}</span>
                    {p.fileNumber && (
                      <span>{tr(`• ملف #${p.fileNumber}`, `• File #${p.fileNumber}`)}</span>
                    )}
                    {p.age && <span>{tr(`• ${p.age} سنة`, `• ${p.age} yrs`)}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                  <Link
                    href={`/dashboard/appointments/new?patientId=${encodeURIComponent(p.id)}${doctorId ? `&doctorId=${encodeURIComponent(doctorId)}` : ''}`}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B7B5E] hover:bg-[#09634C] text-white text-xs font-bold transition-all shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{tr('تسجيل كشف اليوم', 'Register Visit Today')}</span>
                  </Link>

                  <Link
                    href={`/dashboard/patients/${p.id}`}
                    className="inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold transition-all"
                    title={tr('فتح الملف الطبي للمريض', 'Open patient medical file')}
                  >
                    <FileText className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. جدول حالات انتظار اليوم (10 حالات فقط) */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
        {visiblePatients.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-bold text-slate-600">
              {searchTerm
                ? tr('لا توجد نتائج مطابقة في قائمة اليوم', "No matching results in today's list")
                : activeTab === 'COMPLETED'
                ? tr('لا يوجد مرضى أتموا الكشف وغادروا حتى الآن اليوم', 'No patients have completed their visit yet today')
                : tr('لا يوجد مرضى في قائمة الانتظار حالياً', 'No patients currently in the waiting queue')}
            </p>
            {searchTerm && searchResults.length === 0 && (
              <p className="text-xs text-slate-400">
                {tr(
                  'يمكنك الضغط على زر "حجز جديد" لتسجيل مريض جديد غير مسجل مسبقاً.',
                  'You can click "New Booking" to register a new patient.'
                )}
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500 font-bold text-xs">
                  <th className="py-3 px-4 text-start w-14">#</th>
                  <th className="py-3 px-4 text-start">{t.patient}</th>
                  <th className="py-3 px-4 text-start">{t.doctor}</th>
                  <th className="py-3 px-4 text-center">{t.appointmentType}</th>
                  <th className="py-3 px-4 text-center">{t.status}</th>
                  <th className="py-3 px-4 text-center">{t.waitingDuration}</th>
                  <th className="py-3 px-4 text-center">{t.financialStatus}</th>
                  <th className="py-3 px-4 text-end">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {visiblePatients.map((patient) => {
                  const queueNo = String(patient.queueNumber).padStart(2, '0');
                  const cleanDoctor = formatDoctorName(
                    patient.doctorName?.replace(/\s*\([^)]*\)/g, '').trim(),
                    isAr
                  );

                  return (
                    <tr
                      key={patient.id}
                      className={`transition-colors ${
                        patient.status === 'PENDING_CHECKOUT'
                          ? 'bg-amber-50/40 hover:bg-amber-50/70 border-s-[3px] border-s-amber-400'
                          : patient.status === 'IN_PROGRESS'
                          ? 'bg-emerald-50/30 hover:bg-emerald-50/60 border-s-[3px] border-s-emerald-500'
                          : patient.status === 'COMPLETED'
                          ? 'bg-slate-50/30 hover:bg-slate-100/50 border-s-[3px] border-s-slate-200'
                          : 'hover:bg-slate-50/70 border-s-[3px] border-s-transparent'
                      }`}
                    >
                      {/* رقم الكشف */}
                      <td className="py-3.5 px-4 text-start whitespace-nowrap">
                        <span className="inline-flex items-center justify-center min-w-[32px] h-7 px-2 rounded-lg bg-slate-100 text-slate-700 font-mono font-black text-xs">
                          #{queueNo}
                        </span>
                      </td>

                      {/* اسم المريض وبياناته */}
                      <td className="py-3.5 px-4 text-start">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-black text-slate-900 text-sm">
                              {patient.patientName}
                            </span>
                            {(patient.fileNumber || patient.patientFileNumber) && (
                              <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-800 text-[10px] font-mono font-bold border border-emerald-200/60">
                                #{patient.fileNumber || patient.patientFileNumber}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500">
                            <span className="font-mono text-[11.5px]" dir="ltr">
                              {patient.patientPhone || tr('لا يوجد هاتف', 'No phone')}
                            </span>
                            {patient.patientAge && (
                              <span className="text-[11px] text-slate-400">
                                • {tr(`${patient.patientAge} سنة`, `${patient.patientAge} yrs`)}
                              </span>
                            )}
                            {(patient.bpSystolic || patient.bpDiastolic) && (
                              <span
                                dir="ltr"
                                className="px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200/80 text-[10.5px] font-mono font-black"
                              >
                                BP {patient.bpSystolic || '?'}/{patient.bpDiastolic || '?'}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* الطبيب المعالج */}
                      <td className="py-3.5 px-4 text-start whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-bold text-xs text-slate-800">
                            {cleanDoctor}
                          </span>
                        </div>
                      </td>

                      {/* نوع الكشف ومصدر الحجز */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="inline-block px-2.5 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200/60">
                            {patient.type === 'EXAMINATION'
                              ? t.checkup
                              : patient.type === 'CONSULTATION'
                              ? t.consultation
                              : getAppointmentTypeLabel(patient.type, isAr)}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {patient.source === 'WALK_IN'
                              ? tr('كشف مباشر', 'Walk-in')
                              : tr('حجز مسبق', 'Scheduled')}
                          </span>
                        </div>
                      </td>

                      {/* الحالة الطبية الحالية بتصميم منسق ومريح للعين */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {patient.status === 'IN_PROGRESS' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span>{t.inCheckup}</span>
                          </span>
                        ) : patient.status === 'PENDING_CHECKOUT' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                            <span>{tr('بانتظار المحاسبة', 'Pending Checkout')}</span>
                          </span>
                        ) : patient.status === 'COMPLETED' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200/60">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                            <span>{tr('تم الكشف والمغادرة', 'Completed')}</span>
                          </span>
                        ) : patient.status === 'WAITING' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200/70">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                            <span>{t.waiting}</span>
                          </span>
                        ) : (
                          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                            {patient.status}
                          </span>
                        )}
                      </td>

                      {/* مدة الانتظار */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {patient.waitingMinutes !== null ? (
                          <div className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                            <Clock
                              className={`w-3.5 h-3.5 ${
                                patient.waitingMinutes > 30 ? 'text-amber-500' : 'text-slate-400'
                              }`}
                            />
                            <span className={patient.waitingMinutes > 30 ? 'text-amber-700 font-bold' : ''}>
                              {tr(`${patient.waitingMinutes} دقيقة`, `${patient.waitingMinutes} min`)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>

                      {/* الموقف المالي والمتبقي */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {patient.isExempt ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200/60">
                            <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
                            <span>{t.exempt}</span>
                          </span>
                        ) : patient.isFullyPaid || patient.remainingAmount === 0 ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{t.paidInFull}</span>
                          </span>
                        ) : patient.remainingAmount > 0 ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            <span>{tr(`متبقي: ${patient.remainingAmount} ج.م`, `Due: ${patient.remainingAmount} EGP`)}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 font-bold">
                            {tr('خالص', 'Settled')}
                          </span>
                        )}
                      </td>

                      {/* إجراءات الموعد */}
                      <td className="py-3.5 px-4 text-end whitespace-nowrap">
                        <TableAppointmentsRowActions
                          appointmentId={patient.id}
                          patientName={patient.patientName}
                          status={patient.status as 'WAITING' | 'IN_PROGRESS' | 'BOOKED' | 'PENDING_CHECKOUT' | 'COMPLETED'}
                          hasRemaining={!patient.isFullyPaid && patient.remainingAmount > 0}
                          remainingAmount={patient.remainingAmount}
                          totalAmount={patient.totalAmount || 0}
                          paidAmount={patient.paidAmount || 0}
                          doctorId={doctorId}
                          doctorName={patient.doctorName}
                          type={patient.type}
                          bpSystolic={patient.bpSystolic}
                          bpDiastolic={patient.bpDiastolic}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
