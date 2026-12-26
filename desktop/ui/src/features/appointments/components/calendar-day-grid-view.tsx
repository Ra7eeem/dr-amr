'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  User,
  Stethoscope,
  Plus,
  Calendar as CalendarIcon,
  Filter,
  LayoutGrid,
  Table as TableIcon,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  LogIn,
} from 'lucide-react';
import { DaySlotItem, DaySlotAppointment, WeekAppointmentItem } from '../types/calendar';
import { TodayQueueItem } from '../apis/appointment.api';
import { openInNewWindow } from '@/shared/utils/open-window';
import { useAppLocale } from '@/shared/hooks/use-app-locale';
import { getClinicTodayDate, getClinicCurrentHour } from '@/shared/utils/clinic-date';
import { formatTime12h, getAppointmentTypeColorClasses, getAppointmentTypeLabel } from '../constants/booking.constant';

export interface CalendarDayGridViewProps {
  date: string;
  dayName?: string;
  dayNumber?: number;
  isToday?: boolean;
  slots: DaySlotItem[];
  appointments?: WeekAppointmentItem[];
  queueItems?: TodayQueueItem[];
  selectedDoctorId?: string;
  isDoctorView?: boolean;
  compactHeader?: boolean;
  onAdmit?: (id: string) => void;
  isAdmitting?: boolean;
  admittingId?: string | null;
  onFinishExam?: (id: string) => void;
  isFinishingExam?: boolean;
  finishingExamId?: string | null;
}

const HOURS = [
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
  '22:00',
  '23:00',
];

const INTERVAL_MINUTES = ['00', '15', '30', '45'];

const isDoctorFinishedStatus = (status?: string) =>
  status === 'COMPLETED' || status === 'DONE' || status === 'PENDING_CHECKOUT';

export function CalendarDayGridView({
  date,
  dayName,
  dayNumber,
  isToday: initialIsToday,
  slots = [],
  appointments = [],
  queueItems = [],
  selectedDoctorId,
  isDoctorView,
  compactHeader = false,
  onAdmit,
  isAdmitting,
  admittingId,
  onFinishExam,
  isFinishingExam,
  finishingExamId,
}: CalendarDayGridViewProps) {
  const { isAr, dir, tr } = useAppLocale();
  const router = useRouter();

  // نمط العرض: شبكة مربعات مرنة vs جدول تفصيلي بالساعات
  const [layoutMode, setLayoutMode] = useState<'grid' | 'table'>('grid');
  // فلترة الحالات
  const [statusFilter, setStatusFilter] = useState<'all' | 'booked_only' | 'waiting_only' | 'available_only'>('all');
  // إظهار/إخفاء الساعات السابقة (الافتراضي: مخفية لتبدأ الشاشة من الساعة الحالية)
  const [showPastHours, setShowPastHours] = useState(false);
  // في شاشة الدكتور: إخفاء الكشوفات المنتهية تلقائياً لتبقى الشاشة نظيفة مع زر لعرض كل مواعيد اليوم
  const [showAllToday, setShowAllToday] = useState(!isDoctorView);

  const handleToggleShowAllToday = () => {
    setShowAllToday((prev) => {
      const next = !prev;
      setShowPastHours(next);
      return next;
    });
  };

  // حساب معلومات اليوم
  const dayInfo = useMemo(() => {
    try {
      const d = new Date(date + 'T12:00:00Z');
      const localeCode = isAr ? 'ar-EG' : 'en-US';
      const computedDayName = isAr
        ? dayName || d.toLocaleDateString(localeCode, { weekday: 'long', timeZone: 'UTC' })
        : d.toLocaleDateString(localeCode, { weekday: 'long', timeZone: 'UTC' });
      const computedDayNumber = dayNumber || d.getUTCDate();
      const monthName = d.toLocaleDateString(localeCode, { month: 'long', timeZone: 'UTC' });
      const year = d.getUTCFullYear();

      const todayIso = getClinicTodayDate();
      const isToday = initialIsToday !== undefined ? initialIsToday : date === todayIso;

      return {
        dayName: computedDayName,
        dayNumber: computedDayNumber,
        monthName,
        year,
        fullFormattedDate: `${computedDayName} ${computedDayNumber} ${monthName} ${year}`,
        isToday,
      };
    } catch {
      return {
        dayName: (isAr ? dayName : undefined) || tr('اليوم', 'Today'),
        dayNumber: dayNumber || 1,
        monthName: '',
        year: 2026,
        fullFormattedDate: date,
        isToday: Boolean(initialIsToday),
      };
    }
  }, [date, dayName, dayNumber, initialIsToday, isAr, tr]);

  // تجميع المواعيد لهذا اليوم من slots و appointments و queueItems
  const dayAppointments = useMemo(() => {
    const map = new Map<string, any>();
    const fallbackPatientName = tr('مريض مسجل', 'Registered Patient');

    // 1. من slots
    slots.forEach((s) => {
      const appts = s.appointments && s.appointments.length > 0 ? s.appointments : s.appointment ? [s.appointment] : [];
      appts.forEach((a: any) => {
        if (a && a.id) {
          map.set(a.id, {
            ...a,
            id: a.id,
            patientId: a.patientId || a.patient?.id || a.patient?._id || '',
            patientName: a.patientName || a.patient?.fullName || fallbackPatientName,
            patientPhone: a.patientPhone || a.patient?.phone || '',
            startTime: a.startTime || s.time,
            type: a.type,
            status: a.status,
            queueNumber: a.queueNumber,
            queueOrder: a.queueOrder,
            doctorName: a.doctorName,
            doctorId: a.doctorId,
            totalAmount: Number(a.totalAmount || a.examinationFee || 0),
            paidAmount: Number(a.paidAmount || 0),
            remainingAmount: Number(a.remainingAmount || 0),
            discount: Number(a.discount || 0),
            isExempt: Boolean(a.isExempt || a.totalAmount === 0),
            isFullyPaid: Boolean(a.isFullyPaid || (a.totalAmount > 0 && a.paidAmount >= a.totalAmount)),
            hasRemaining: Boolean(a.hasRemaining || (a.remainingAmount > 0)),
          });
        }
      });
    });

    // 2. من appointments (WeekAppointmentItem)
    appointments.forEach((a: any) => {
      if (a.clinicDate === date && !map.has(a.id)) {
        map.set(a.id, {
          ...a,
          id: a.id,
          patientId: a.patientId || a.patient?.id || a.patient?._id || '',
          patientName: a.patientName || a.patient?.fullName || fallbackPatientName,
          startTime: a.startTime,
          type: a.type,
          status: a.status,
          queueNumber: a.queueNumber,
          doctorName: a.doctorName,
          doctorId: a.doctorId,
          totalAmount: Number(a.totalAmount || a.examinationFee || 0),
          paidAmount: Number(a.paidAmount || 0),
          remainingAmount: Number(a.remainingAmount || 0),
          discount: Number(a.discount || 0),
          isExempt: Boolean(a.isExempt || a.totalAmount === 0),
          isFullyPaid: Boolean(a.isFullyPaid || (a.totalAmount > 0 && a.paidAmount >= a.totalAmount)),
          hasRemaining: Boolean(a.hasRemaining || (a.remainingAmount > 0)),
        });
      }
    });

    // 3. من queueItems (TodayQueueItem - تعكس أحدث تعديلات الأسعار والحالات لحظياً)
    queueItems.forEach((q: any) => {
      const existing = map.get(q.id);
      const qTotal = Number(q.totalAmount ?? q.examinationFee ?? existing?.totalAmount ?? 0);
      const qPaid = Number(q.paidAmount ?? existing?.paidAmount ?? 0);
      const qRemaining = Number(q.remainingAmount ?? existing?.remainingAmount ?? Math.max(0, qTotal - qPaid));
      const qIsExempt = Boolean(q.isExempt ?? (qTotal === 0));
      const qIsFullyPaid = Boolean(q.isFullyPaid || (qTotal > 0 && qRemaining === 0 && qPaid >= qTotal));
      const qHasRemaining = Boolean(q.hasRemaining || qRemaining > 0);

      if (!existing) {
        map.set(q.id, {
          ...q,
          id: q.id,
          patientId: q.patientId || q.patient?.id || q.patient?._id || '',
          patientName: q.patientName || q.patient?.fullName || fallbackPatientName,
          patientPhone: q.patientPhone || q.patient?.phone || '',
          startTime: q.startTime || '09:00',
          type: q.type,
          status: q.status,
          queueNumber: q.queueNumber,
          queueOrder: q.queueOrder,
          doctorName: '',
          totalAmount: qTotal,
          paidAmount: qPaid,
          remainingAmount: qRemaining,
          discount: Number(q.discount || 0),
          isExempt: qIsExempt,
          isFullyPaid: qIsFullyPaid,
          hasRemaining: qHasRemaining,
        });
      } else {
        map.set(q.id, {
          ...existing,
          patientName: q.patientName || existing.patientName,
          patientPhone: q.patientPhone || existing.patientPhone,
          type: q.type || existing.type,
          status: q.status || existing.status,
          queueNumber: q.queueNumber ?? existing.queueNumber,
          queueOrder: q.queueOrder ?? existing.queueOrder,
          totalAmount: qTotal,
          paidAmount: qPaid,
          remainingAmount: qRemaining,
          discount: Number(q.discount ?? existing.discount ?? 0),
          isExempt: qIsExempt,
          isFullyPaid: qIsFullyPaid,
          hasRemaining: qHasRemaining,
        });
      }
    });

    return Array.from(map.values());
  }, [slots, appointments, queueItems, date, tr]);

  // المواعيد الظاهرة في الشبكة والجدول (في شاشة الدكتور: نخفي الكشوفات المنتهية ما لم يطلب الدكتور عرض كل مواعيد اليوم)
  const visibleDayAppointments = useMemo(() => {
    if (isDoctorView && !showAllToday) {
      return dayAppointments.filter((a) => !isDoctorFinishedStatus(a.status));
    }
    return dayAppointments;
  }, [dayAppointments, isDoctorView, showAllToday]);

  // خريطة لتسريع البحث عن المواعيد في وقت محدد
  const apptsByExactTime = useMemo(() => {
    const m = new Map<string, any[]>();
    visibleDayAppointments.forEach((a) => {
      const t = (a.startTime || '09:00').trim();
      const list = m.get(t) || [];
      list.push(a);
      m.set(t, list);
    });
    return m;
  }, [visibleDayAppointments]);

  // إحصائيات سريعة لليوم
  const stats = useMemo(() => {
    const totalBooked = dayAppointments.length;
    const completed = dayAppointments.filter((a) => isDoctorFinishedStatus(a.status)).length;
    const activeCount = totalBooked - completed;
    const waiting = dayAppointments.filter((a) => a.status === 'WAITING' || a.status === 'IN_PROGRESS').length;
    const bookedOnly = dayAppointments.filter((a) => a.status === 'BOOKED' || a.status === 'CONFIRMED').length;
    const availableSlotsCount = slots.filter((s) => !s.isBooked).length;
    return {
      totalBooked,
      completed,
      activeCount,
      waiting,
      bookedOnly,
      availableSlotsCount: Math.max(availableSlotsCount, 32 - totalBooked),
    };
  }, [dayAppointments, slots]);

  // حساب الساعة الحالية في توقيت العيادة وتحديثها تلقائياً مع مرور الوقت
  const [currentHourNum, setCurrentHourNum] = useState<number>(() => getClinicCurrentHour());

  useEffect(() => {
    const syncHour = () => setCurrentHourNum(getClinicCurrentHour());
    syncHour();
    const intervalId = window.setInterval(syncHour, 30_000);
    window.addEventListener('focus', syncHour);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncHour);
    };
  }, []);

  const currentHourStr = useMemo(() => {
    return `${currentHourNum.toString().padStart(2, '0')}:00`;
  }, [currentHourNum]);

  // المربعات الزمنية الكاملة
  const allSlotBoxes = useMemo(() => {
    const standardTimes = [
      '08:00', '08:30', '09:00', '09:30', '10:00', '10:30',
      '11:00', '11:30', '12:00', '12:30', '13:00', '13:30',
      '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
      '17:00', '17:30', '18:00', '18:30', '19:00', '19:30',
      '20:00', '20:30', '21:00', '21:30', '22:00', '22:30',
      '23:00', '23:30',
    ];

    const allTimesSet = new Set(standardTimes);
    visibleDayAppointments.forEach((a) => {
      if (a.startTime) allTimesSet.add(a.startTime);
    });

    const sortedTimes = Array.from(allTimesSet).sort();

    return sortedTimes.map((timeStr) => {
      const appts = apptsByExactTime.get(timeStr) || [];
      const isBooked = appts.length > 0;
      const primaryAppt = appts[0] || null;
      const slotHour = parseInt(timeStr.split(':')[0], 10);
      const isPast = dayInfo.isToday && slotHour < currentHourNum;
      const hasWaitingPatient = appts.some((a) => a.status === 'WAITING' || a.status === 'IN_PROGRESS');

      return {
        time: timeStr,
        isBooked,
        appointment: primaryAppt,
        appointments: appts,
        isPast,
        hasWaitingPatient,
      };
    });
  }, [visibleDayAppointments, apptsByExactTime, dayInfo.isToday, currentHourNum]);

  // حساب عدد الفترات السابقة التي تم إخفاؤها
  const hiddenPastSlotsCount = useMemo(() => {
    if (!dayInfo.isToday) return 0;
    return allSlotBoxes.filter((b) => b.isPast && !b.hasWaitingPatient).length;
  }, [allSlotBoxes, dayInfo.isToday]);

  // الفترات بعد تصفية الساعات السابقة وتطبيق فلاتر الحالات
  const visibleSlotBoxes = useMemo(() => {
    let list = allSlotBoxes;

    // 1. استبعاد الساعات السابقة إلا إذا طلب المستخدم إظهارها أو إذا كان هناك مريض في الانتظار
    if (dayInfo.isToday && !showPastHours) {
      list = list.filter((b) => !b.isPast || b.hasWaitingPatient);
    }

    // 2. تطبيق فلتر الحالة
    if (statusFilter === 'booked_only') {
      list = list.filter((b) => b.isBooked);
    } else if (statusFilter === 'waiting_only') {
      list = list.filter(
        (b) =>
          b.isBooked &&
          b.appointments.some((a) => a.status === 'WAITING' || a.status === 'IN_PROGRESS')
      );
    } else if (statusFilter === 'available_only') {
      list = list.filter((b) => !b.isBooked);
    }

    return list;
  }, [allSlotBoxes, dayInfo.isToday, showPastHours, statusFilter]);

  // الساعات المعروضة لجدول الساعات التفصيلي
  const visibleHours = useMemo(() => {
    if (!dayInfo.isToday || showPastHours) return HOURS;
    return HOURS.filter((hour) => {
      const h = parseInt(hour.split(':')[0], 10);
      if (h >= currentHourNum) return true;
      const hasWaiting = INTERVAL_MINUTES.some((min) => {
        const appts = apptsByExactTime.get(`${hour.split(':')[0]}:${min}`) || [];
        return appts.some((a) => a.status === 'WAITING' || a.status === 'IN_PROGRESS');
      });
      return hasWaiting;
    });
  }, [dayInfo.isToday, showPastHours, currentHourNum, apptsByExactTime]);

  // فتح شاشة الحجز لموعد جديد
  const handleEmptySlotClick = (timeStr: string) => {
    if (!isDoctorView) {
      router.push(
        `/dashboard/appointments/new?date=${date}&time=${timeStr}${
          selectedDoctorId ? `&doctorId=${selectedDoctorId}` : ''
        }`
      );
    }
  };

  // إدخال المريض فورياً ونقله لشيت الكشف الطبي في نافذة مستقلة
  const handleAdmitAndOpenExam = (e: React.MouseEvent, apptId: string) => {
    e.stopPropagation();
    e.preventDefault();
    if (onAdmit) {
      onAdmit(apptId);
    }
    openInNewWindow(`/dashboard/examination/${apptId}`);
  };

  // رابط الملف الطبي للمريض (للشاشات المختلفة)
  const getPatientProfileUrl = (patientId?: string) => {
    if (!patientId) return null;
    return isDoctorView
      ? `/dashboard/view-patients/${patientId}`
      : `/dashboard/patients/${patientId}`;
  };

  // دالة تحديد وسم الحالة المالية للمريض (طلب الطبيب لمعرفة المعفى / الخصم / المسدد)
  const renderFinancialBadge = (appt: any) => {
    if (!appt) return null;
    const isExempt = Boolean(appt.isExempt || (appt.totalAmount === 0 && appt.paidAmount === 0));
    const discount = Number(appt.discount || 0);
    const paidAmount = Number(appt.paidAmount || 0);
    const totalAmount = Number(appt.totalAmount || 0);
    const remainingAmount = Number(appt.remainingAmount || 0);
    const isFullyPaid = Boolean(appt.isFullyPaid || (totalAmount > 0 && paidAmount >= totalAmount));

    if (isExempt) {
      return (
        <span
          className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md bg-purple-100 text-purple-900 border border-purple-200 text-[9px] font-black shrink-0"
          title={tr('المريض معفى من الرسوم (حالة خاصة / مجاني)', 'Patient is fee-exempt (special case / free)')}
        >
          <span>{tr('🟣 مجاني', '🟣 Free')}</span>
        </span>
      );
    }

    if (discount > 0 || (paidAmount > 0 && remainingAmount > 0)) {
      return (
        <span
          className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md bg-amber-100 text-amber-950 border border-amber-300 text-[9px] font-black shrink-0"
          title={tr(
            `معمول له خصم: ${discount} ج.م | مدفوع: ${paidAmount} ج.م | متبقي: ${remainingAmount} ج.م`,
            `Discount: ${discount} EGP | Paid: ${paidAmount} EGP | Remaining: ${remainingAmount} EGP`
          )}
        >
          <span>
            🟡{' '}
            {discount > 0
              ? tr(`خصم (${discount})`, `Discount (${discount})`)
              : tr('دفع جزئي', 'Partial')}
          </span>
        </span>
      );
    }

    if (isFullyPaid) {
      return (
        <span
          className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-300 text-[9px] font-black shrink-0"
          title={tr(`مسدد بالكامل (${paidAmount} ج.م)`, `Paid in full (${paidAmount} EGP)`)}
        >
          <span>{tr('🟢 دافع كامل', '🟢 Paid')}</span>
        </span>
      );
    }

    if (remainingAmount > 0 || totalAmount > 0) {
      return (
        <span
          className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md bg-rose-100 text-rose-900 border border-rose-300 text-[9px] font-black shrink-0"
          title={tr(
            `متبقي عليه: ${remainingAmount || totalAmount} ج.م`,
            `Remaining: ${remainingAmount || totalAmount} EGP`
          )}
        >
          <span>
            {tr(
              `🔴 متبقي (${remainingAmount || totalAmount})`,
              `🔴 Due (${remainingAmount || totalAmount})`
            )}
          </span>
        </span>
      );
    }

    return null;
  };

  return (
    <div className="space-y-3.5 select-none" dir={dir}>
      {/* ================== الشريط العلوي الهادئ والمريح للعين ================== */}
      <div className="bg-white rounded-2xl p-3 sm:p-3.5 border border-slate-200/80 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* معلومات اليوم وتنبيه بداية الساعات من الوقت الحالي */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-sm font-black text-[#074C3A]">
              {dayInfo.dayName} {dayInfo.dayNumber} {dayInfo.monthName}
            </span>
            {dayInfo.isToday && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-[#074C3A] text-[11px] font-black border border-emerald-300">
                {tr('اليوم', 'Today')}
              </span>
            )}
          </div>

          {/* زر خاص بشاشة الدكتور: عرض كل مواعيد اليوم (شامل المنتهية والساعات السابقة) أو العودة للحالات المتبقية فقط */}
          {isDoctorView && (
            <button
              type="button"
              onClick={handleToggleShowAllToday}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all border cursor-pointer shadow-2xs ${
                showAllToday
                  ? 'bg-[#074C3A] text-white border-[#074C3A] hover:bg-[#0B7B5E]'
                  : 'bg-[#E3F5EE] hover:bg-[#D0EFE3] text-[#074C3A] border-[#B4DFCF]'
              }`}
              title={tr(
                'عرض كل مواعيد اليوم بما فيها الكشوفات المنتهية أو إخفاء المنتهية',
                'Show all appointments for today including completed exams, or hide completed ones'
              )}
            >
              {showAllToday ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>
                    {tr(
                      `إخفاء الكشوفات المنتهية (${stats.completed})`,
                      `Hide Completed (${stats.completed})`
                    )}
                  </span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-[#0B7B5E]" />
                  <span>
                    {tr(
                      `عرض كل مواعيد اليوم (${stats.totalBooked})`,
                      `Show All Today (${stats.totalBooked})`
                    )}
                  </span>
                  {stats.completed > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-white text-[#074C3A] text-[10px] font-mono font-black border border-[#B4DFCF]">
                      +{stats.completed} {tr('منتهي', 'done')}
                    </span>
                  )}
                </>
              )}
            </button>
          )}

          {/* زر تبديل إظهار / إخفاء الساعات السابقة */}
          {dayInfo.isToday && hiddenPastSlotsCount > 0 && (
            <button
              type="button"
              onClick={() => setShowPastHours(!showPastHours)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold transition-all border bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200 cursor-pointer shadow-2xs"
              title={tr('الضغط لعرض أو إخفاء الساعات الصباحية السابقة', 'Click to show or hide earlier morning hours')}
            >
              {showPastHours ? (
                <>
                  <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                  <span>{tr('إخفاء الساعات السابقة', 'Hide earlier hours')}</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-[#0B7B5E]" />
                  <span>
                    {tr(
                      `الساعات السابقة مخفية (${hiddenPastSlotsCount} فترة)`,
                      `Earlier hours hidden (${hiddenPastSlotsCount} slots)`
                    )}
                  </span>
                </>
              )}
            </button>
          )}

          {dayInfo.isToday && !showPastHours && (
            <span className="text-xs font-bold text-[#0B7B5E] flex items-center gap-1 bg-[#E3F5EE]/70 px-2.5 py-1 rounded-xl border border-[#D0E5DC]">
              <Clock className="w-3.5 h-3.5" />
              <span>
                {tr(
                  `يبدأ من الساعة الحالية (${formatTime12h(currentHourStr, isAr)})`,
                  `Starts from current hour (${formatTime12h(currentHourStr, isAr)})`
                )}
              </span>
            </span>
          )}
        </div>

        {/* فلاتر الحالات ونمط العرض */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* فلاتر الحالات */}
          <div className="h-8 p-0.5 rounded-xl bg-slate-100 border border-slate-200/60 flex items-center gap-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`h-7 px-2.5 rounded-lg cursor-pointer transition-all ${
                statusFilter === 'all'
                  ? 'bg-white text-[#074C3A] shadow-xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isDoctorView && !showAllToday
                ? tr(`المتبقية (${stats.activeCount})`, `Remaining (${stats.activeCount})`)
                : tr(`الكل (${stats.totalBooked})`, `All (${stats.totalBooked})`)}
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('waiting_only')}
              className={`h-7 px-2.5 rounded-lg cursor-pointer transition-all ${
                statusFilter === 'waiting_only'
                  ? 'bg-amber-500 text-white shadow-xs font-black'
                  : 'text-amber-800 hover:text-amber-950'
              }`}
            >
              {tr(`انتظار (${stats.waiting})`, `Waiting (${stats.waiting})`)}
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('booked_only')}
              className={`h-7 px-2.5 rounded-lg cursor-pointer transition-all ${
                statusFilter === 'booked_only'
                  ? 'bg-[#074C3A] text-white shadow-xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isDoctorView && !showAllToday
                ? tr(`محجوزة (${stats.activeCount})`, `Booked (${stats.activeCount})`)
                : tr(`محجوزة (${stats.totalBooked})`, `Booked (${stats.totalBooked})`)}
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('available_only')}
              className={`h-7 px-2.5 rounded-lg cursor-pointer transition-all ${
                statusFilter === 'available_only'
                  ? 'bg-emerald-700 text-white shadow-xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tr('متاحة', 'Available')}
            </button>
          </div>

          {/* أزرار نمط العرض (شبكة vs جدول) */}
          <div className="h-8 p-0.5 rounded-xl bg-slate-100 border border-slate-200/60 flex items-center gap-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setLayoutMode('grid')}
              className={`h-7 px-2 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                layoutMode === 'grid'
                  ? 'bg-[#074C3A] text-white shadow-xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title={tr('شبكة المربعات', 'Grid view')}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>{tr('مربعات', 'Grid')}</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('table')}
              className={`h-7 px-2 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                layoutMode === 'table'
                  ? 'bg-[#074C3A] text-white shadow-xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title={tr('جدول الساعات التفصيلي', 'Detailed hourly table')}
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>{tr('جدول', 'Table')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ================== محتوى المربعات ================== */}
      {layoutMode === 'grid' ? (
        /* النمط 1: شبكة المربعات الصغيرة (Compact Box Grid) */
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-xs">
          {visibleSlotBoxes.length === 0 ? (
            <div className="text-center py-12 text-slate-400 font-bold text-xs">
              {tr('لا توجد فترات مطابقة للفلتر المحدد', 'No time slots match the selected filter')}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
              {visibleSlotBoxes.map((slotBox) => {
                const { time, isBooked, appointment, appointments, isPast, hasWaitingPatient } = slotBox;
                const isCurrentHour = dayInfo.isToday && time.startsWith(currentHourStr.slice(0, 2));

                if (!isBooked) {
                  /* مربع فترة شاغرة / متاح */
                  return (
                    <div
                      key={time}
                      onClick={() => handleEmptySlotClick(time)}
                      className={`p-3.5 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 hover:bg-emerald-50/40 hover:border-[#0B7B5E] transition-all flex flex-col justify-between min-h-[96px] group relative ${
                        isDoctorView ? 'cursor-default' : 'cursor-pointer hover:shadow-xs'
                      } ${isCurrentHour ? 'ring-2 ring-emerald-500/30 border-[#0B7B5E]' : ''}`}
                    >
                      {isCurrentHour && (
                        <div className="absolute top-0 right-0 left-0 h-1 bg-[#0B7B5E] rounded-t-xl" />
                      )}

                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-slate-600 group-hover:text-[#074C3A]">
                          {formatTime12h(time, isAr)}
                        </span>
                        {isCurrentHour ? (
                          <span className="text-[10px] font-black text-[#0B7B5E] bg-emerald-100 px-1.5 py-0.2 rounded-md">
                            {tr('الآن 🔴', 'Now 🔴')}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-slate-400">{tr('متاح', 'Available')}</span>
                        )}
                      </div>

                      <div className="text-center py-1">
                        {!isDoctorView ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B7B5E] opacity-70 group-hover:opacity-100 transition-opacity">
                            <Plus className="w-3 h-3 stroke-[3]" />
                            <span>{tr('حجز', 'Book')}</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-300 font-bold">{tr('— فارغ —', '— Empty —')}</span>
                        )}
                      </div>

                      <div className="text-[10px] text-slate-400 font-mono text-center">
                        {time}
                      </div>
                    </div>
                  );
                }

                /* مربع موعد محجوز */
                const isCompleted = isDoctorFinishedStatus(appointment?.status);
                const isPendingCheckout = appointment?.status === 'PENDING_CHECKOUT';
                const isWaiting =
                  appointment?.status === 'WAITING' || appointment?.status === 'IN_PROGRESS';
                const isInProgress = appointment?.status === 'IN_PROGRESS';

                const typeColors = getAppointmentTypeColorClasses(appointment?.type);
                const boxStyle = `${typeColors.card}${isCompleted ? ' opacity-75' : ''}`;

                return (
                  <div
                    key={time}
                    className={`p-3.5 rounded-2xl border-2 transition-all flex flex-col justify-between min-h-[102px] relative ${boxStyle} ${
                      isCurrentHour ? 'ring-2 ring-rose-400' : ''
                    }`}
                  >
                    {/* وسم الوقت الحالي */}
                    {isCurrentHour && (
                      <div className="absolute -top-1.5 start-3 bg-rose-500 text-white text-[9px] font-black px-1.5 py-0.2 rounded-full shadow-2xs">
                        {tr('الآن 🔴', 'Now 🔴')}
                      </div>
                    )}

                    {/* تنبيه إذا كانت الحالة السابقة لا تزال في الانتظار */}
                    {isPast && hasWaitingPatient && (
                      <div className="absolute -top-1.5 end-2 bg-amber-500 text-white text-[9px] font-black px-1.5 py-0.2 rounded-full shadow-2xs">
                        {tr('⚠️ فترة سابقة', '⚠️ Past slot')}
                      </div>
                    )}

                    {/* السطر الأول: الوقت ورقم الانتظار ونوع الكشف */}
                    <div className="flex items-center justify-between gap-1 text-[11px] mt-0.5">
                      <span className="font-mono font-black">{formatTime12h(time, isAr)}</span>
                      <div className="flex items-center gap-1">
                        {appointment?.queueNumber && (
                          <span className="px-1.5 py-0.2 rounded-md bg-white font-mono font-black text-[10px] shadow-2xs">
                            #{appointment.queueNumber}
                          </span>
                        )}
                        <span className={`px-1.5 py-0.2 rounded-md font-black text-[10px] shadow-2xs ${typeColors.pill}`}>
                          {getAppointmentTypeLabel(appointment?.type, isAr)}
                        </span>
                      </div>
                    </div>

                    {/* الوسم المالي للطبيب + أيقونة فتح ملف المريض */}
                    <div className="flex items-center justify-between gap-1 mt-1">
                      {renderFinancialBadge(appointment)}
                      {appointment?.patientId && (
                        <Link
                          href={getPatientProfileUrl(appointment.patientId) || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const url = getPatientProfileUrl(appointment.patientId);
                            if (url) openInNewWindow(url);
                          }}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md bg-white/90 hover:bg-white text-slate-700 hover:text-[#074C3A] text-[9px] font-bold border border-slate-200 transition-all shadow-2xs shrink-0"
                          title={tr('عرض ملف المريض والزيارات السابقة 👤', 'View patient file & visit history 👤')}
                        >
                          <User className="w-2.5 h-2.5 text-slate-500" />
                          <span>{tr('الملف', 'File')}</span>
                        </Link>
                      )}
                    </div>

                    {/* السطر الثاني: اسم المريض بخط عريض وواضح */}
                    <div className="my-1.5">
                      <div className="font-black text-xs truncate" title={appointment?.patientName}>
                        {appointment?.patientName || tr('مريض مسجل', 'Registered Patient')}
                      </div>
                      {appointments.length > 1 && (
                        <span className="text-[10px] font-bold text-slate-500">
                          {tr(`+${appointments.length - 1} موعد إضافي`, `+${appointments.length - 1} more`)}
                        </span>
                      )}
                    </div>

                    {/* السطر الثالث: الحالة والإجراءات المباشرة */}
                    <div className="pt-1 border-t border-black/5 flex items-center justify-between text-[10px] gap-1">
                      <div className="flex items-center gap-1 font-bold">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isCompleted
                              ? 'bg-emerald-600'
                              : isWaiting
                              ? 'bg-amber-500 animate-pulse'
                              : 'bg-sky-600'
                          }`}
                        />
                        <span className="truncate">
                          {isInProgress
                            ? tr('جاري الكشف', 'In Exam')
                            : isWaiting
                            ? tr('في الانتظار', 'Waiting')
                            : isPendingCheckout
                            ? tr('تم الكشف', 'Exam Done')
                            : isCompleted
                            ? tr('مكتمل', 'Completed')
                            : tr('محجوز', 'Booked')}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        {isDoctorView ? (
                          <>
                            {/* زر إدخال فوري والانتقال للكشف فوراً إذا كان بالانتظار أو محجوز */}
                            {(isWaiting || !isCompleted) && (
                              <button
                                type="button"
                                onClick={(e) => handleAdmitAndOpenExam(e, appointment?.id)}
                                className="px-2 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black text-[10px] transition-all shadow-2xs cursor-pointer flex items-center gap-0.5 shrink-0"
                                title={tr('إدخال المريض وفتح استمارة الكشف فوراً 🚪🩺', 'Admit patient & open exam form 🚪🩺')}
                              >
                                <LogIn className="w-2.5 h-2.5" />
                                <span>{tr('دخول', 'Admit')}</span>
                              </button>
                            )}

                            <Link
                              href={`/dashboard/examination/${appointment?.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (appointment?.id) {
                                  openInNewWindow(`/dashboard/examination/${appointment.id}`);
                                }
                              }}
                              className="px-2 py-0.5 rounded-lg bg-[#074C3A] hover:bg-[#0B7B5E] text-white font-black text-[10px] transition-all shadow-2xs cursor-pointer flex items-center gap-0.5 shrink-0"
                              title={tr('فتح استمارة الكشف والروشتة 🩺', 'Open examination & prescription 🩺')}
                            >
                              <Stethoscope className="w-2.5 h-2.5" />
                              <span>
                                {isInProgress
                                  ? tr('كشف', 'Exam')
                                  : isCompleted
                                  ? tr('روشتة', 'Rx')
                                  : tr('فحص', 'Check')}
                              </span>
                            </Link>
                          </>
                        ) : (
                          <Link
                            href={`/dashboard/appointments?date=${date}${
                              selectedDoctorId ? `&doctorId=${selectedDoctorId}` : ''
                            }`}
                            onClick={(e) => e.stopPropagation()}
                            className="px-1.5 py-0.5 rounded-md bg-white/80 hover:bg-white text-slate-700 font-bold text-[10px] transition-all cursor-pointer"
                          >
                            {tr('تفاصيل', 'Details')}
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* النمط 2: جدول الساعات التفصيلي (Hourly Grid Matrix) */
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[760px]">
              {/* ترويسة الأعمدة */}
              <div className="grid grid-cols-5 border-b border-slate-200 text-center text-xs font-black bg-slate-50/80">
                <div className="py-3 px-2 border-e border-slate-200 text-slate-700">
                  {tr('الساعة / الفترة', 'Hour / Slot')}
                </div>
                {INTERVAL_MINUTES.map((min) => (
                  <div
                    key={min}
                    className="py-3 px-2 border-e border-slate-200 text-slate-700 font-mono"
                  >
                    :{min} {tr('دقيقة', 'min')}
                  </div>
                ))}
              </div>

              {/* صفوف الساعات (تبدأ من الساعة الحالية) */}
              <div className="divide-y divide-slate-100">
                {visibleHours.map((hour) => {
                  const hourNumber = parseInt(hour.split(':')[0], 10);
                  const isCurrentHourRow = dayInfo.isToday && hour === currentHourStr;

                  return (
                    <div
                      key={hour}
                      className={`grid grid-cols-5 min-h-[76px] group transition-colors ${
                        isCurrentHourRow ? 'bg-rose-50/30' : 'hover:bg-slate-50/40'
                      }`}
                    >
                      {/* عمود تسمية الساعة */}
                      <div className="p-2 border-e border-slate-100 flex flex-col items-center justify-center font-mono text-xs font-black text-slate-700 bg-slate-50/30">
                        <div className="flex items-center gap-1">
                          <span>{formatTime12h(hour, isAr)}</span>
                          {isCurrentHourRow && (
                            <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 font-sans mt-0.5">
                          {hourNumber < 12
                            ? tr('صباحاً', 'AM')
                            : hourNumber < 17
                            ? tr('ظهراً', 'Afternoon')
                            : tr('مساءً', 'Evening')}
                        </span>
                      </div>

                      {/* خلايا الأرباع لهذا اليوم والساعة */}
                      {INTERVAL_MINUTES.map((min) => {
                        const cellTime = `${hour.split(':')[0]}:${min}`;
                        const cellAppts = apptsByExactTime.get(cellTime) || [];
                        const primaryAppt = cellAppts[0];
                        const isBooked = cellAppts.length > 0;

                        if (!isBooked) {
                          return (
                            <div
                              key={cellTime}
                              onClick={() => handleEmptySlotClick(cellTime)}
                              className={`p-1.5 border-e border-slate-100 flex flex-col justify-center items-center text-center transition-colors ${
                                !isDoctorView
                                  ? 'hover:bg-emerald-50/50 cursor-pointer group/cell'
                                  : 'cursor-default'
                              }`}
                            >
                              <span className="text-[11px] font-mono text-slate-300 font-bold group-hover/cell:text-[#0B7B5E]">
                                {cellTime}
                              </span>
                              {!isDoctorView && (
                                <span className="text-[10px] text-slate-300 group-hover/cell:text-[#0B7B5E] font-bold">
                                  {tr('+ متاح', '+ Open')}
                                </span>
                              )}
                            </div>
                          );
                        }

                        const isCompleted = isDoctorFinishedStatus(primaryAppt.status);
                        const isPendingCheckout = primaryAppt.status === 'PENDING_CHECKOUT';
                        const isWaiting =
                          primaryAppt.status === 'WAITING' || primaryAppt.status === 'IN_PROGRESS';

                        const cellTypeColors = getAppointmentTypeColorClasses(primaryAppt.type);
                        const cellStyle = `${cellTypeColors.card}${isCompleted ? ' opacity-75' : ''}`;

                        return (
                          <div
                            key={cellTime}
                            className="p-1.5 border-e border-slate-100 flex items-center justify-center"
                          >
                            <Link
                              href={
                                isDoctorView
                                  ? `/dashboard/examination/${primaryAppt.id}`
                                  : `/dashboard/appointments?date=${date}${
                                      selectedDoctorId ? `&doctorId=${selectedDoctorId}` : ''
                                    }`
                              }
                              target={isDoctorView ? '_blank' : undefined}
                              rel={isDoctorView ? 'noopener noreferrer' : undefined}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (isDoctorView) {
                                  e.preventDefault();
                                  openInNewWindow(`/dashboard/examination/${primaryAppt.id}`);
                                }
                              }}
                              title={
                                isDoctorView
                                  ? tr('اضغط لفتح استمارة الكشف والروشتة 🩺', 'Click to open examination & prescription 🩺')
                                  : tr('عرض تفاصيل الموعد', 'View appointment details')
                              }
                              className={`w-full h-full p-2 rounded-xl border text-[11px] font-bold shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between ${cellStyle}`}
                            >
                              <div className="flex items-center justify-between text-[10px] font-mono font-black">
                                <span>{cellTime}</span>
                                <span className="px-1 py-0.2 rounded bg-white/80 font-black">
                                  {getAppointmentTypeLabel(primaryAppt.type, isAr)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-1 mt-0.5">
                                <div className="font-black truncate text-xs">
                                  {primaryAppt.patientName}
                                </div>
                                {renderFinancialBadge(primaryAppt)}
                              </div>
                              <div className="text-[10px] text-slate-600 font-bold truncate mt-0.5 flex items-center justify-between">
                                <span>
                                  {primaryAppt.queueNumber ? `#${primaryAppt.queueNumber} • ` : ''}
                                  {isWaiting
                                    ? tr('انتظار', 'Waiting')
                                    : isPendingCheckout
                                    ? tr('تم الكشف', 'Exam Done')
                                    : isCompleted
                                    ? tr('مكتمل', 'Completed')
                                    : tr('محجوز', 'Booked')}
                                </span>
                                {primaryAppt.patientId && (
                                  <span
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      const url = getPatientProfileUrl(primaryAppt.patientId);
                                      if (url) openInNewWindow(url);
                                    }}
                                    className="hover:underline text-[9px] text-[#074C3A] cursor-pointer"
                                  >
                                    {tr('👤 الملف', '👤 File')}
                                  </span>
                                )}
                              </div>
                            </Link>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
