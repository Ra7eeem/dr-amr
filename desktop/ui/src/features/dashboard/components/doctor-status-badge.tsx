'use client';

import React from 'react';
import { Coffee } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { useAppLocale } from '@/shared/hooks/use-app-locale';
import { DoctorLiveStatus } from '@/shared/utils/doctor-status-sync';
import {
  useDoctorStatusQuery,
  useUpdateDoctorStatusMutation,
} from '@/features/appointments/hooks/appointments.hook';

interface DoctorStatusBadgeProps {
  doctorId?: string;
  interactive?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

const STATUS_STYLE: Record<
  DoctorLiveStatus,
  {
    labelKey: 'doctorStatus.available' | 'doctorStatus.onBreak' | 'doctorStatus.withPatient';
    pillClass: string;
    dotClass: string;
    hoverClass: string;
  }
> = {
  AVAILABLE: {
    labelKey: 'doctorStatus.available',
    pillClass: 'bg-emerald-50 text-[#074C3A] border-emerald-200/80',
    dotClass: 'bg-emerald-500 animate-pulse',
    hoverClass: 'hover:bg-emerald-100/80',
  },
  WITH_PATIENT: {
    labelKey: 'doctorStatus.withPatient',
    pillClass: 'bg-sky-50 text-sky-800 border-sky-200/80',
    dotClass: 'bg-sky-500 animate-pulse',
    hoverClass: 'hover:bg-sky-100/80',
  },
  BREAK: {
    labelKey: 'doctorStatus.onBreak',
    pillClass: 'bg-amber-50 text-amber-800 border-amber-200/90',
    dotClass: 'bg-amber-500',
    hoverClass: 'hover:bg-amber-100/80',
  },
};

/**
 * شارة حالة الطبيب اللحظية (متاح / في كشف / في استراحة)
 * تتحدث فوراً عند تبديل الطبيب لحالته أو بدء/إنهاء الكشف أو وصول حدث Socket.IO / BroadcastChannel
 */
export function DoctorStatusBadge({
  doctorId,
  interactive = false,
  size = 'md',
  className,
}: DoctorStatusBadgeProps) {
  const t = useTranslations('Dashboard');
  const { tr } = useAppLocale();
  const { data } = useDoctorStatusQuery(doctorId);
  const updateStatusMutation = useUpdateDoctorStatusMutation();

  const currentStatus: DoctorLiveStatus =
    data?.status && data.status in STATUS_STYLE ? data.status : 'AVAILABLE';
  const cfg = STATUS_STYLE[currentStatus];
  const isBreak = currentStatus === 'BREAK';

  const baseClass = cn(
    'inline-flex items-center gap-1.5 rounded-full border font-bold transition-colors select-none',
    size === 'sm' ? 'px-2.5 py-0.5 text-xs shadow-2xs' : 'h-8 px-3 text-[11px]',
    cfg.pillClass,
    interactive && cfg.hoverClass,
    interactive && 'cursor-pointer active:scale-95 disabled:opacity-60',
    className
  );

  const indicator = isBreak ? (
    <Coffee className="w-3.5 h-3.5 text-amber-600 shrink-0" />
  ) : (
    <span className={cn(size === 'sm' ? 'w-1.5 h-1.5' : 'w-2 h-2', 'rounded-full shrink-0', cfg.dotClass)} />
  );

  const label = <span>{t(cfg.labelKey)}</span>;

  if (interactive) {
    return (
      <button
        type="button"
        disabled={updateStatusMutation.isPending}
        onClick={() => updateStatusMutation.mutate(isBreak ? 'AVAILABLE' : 'BREAK')}
        className={baseClass}
        title={
          isBreak
            ? tr('الضغط للعودة إلى متاح', 'Click to return to Available')
            : tr('الضغط لأخذ استراحة', 'Click to take a break')
        }
        aria-live="polite"
      >
        {indicator}
        {label}
      </button>
    );
  }

  return (
    <div role="status" aria-live="polite" className={baseClass}>
      {indicator}
      {label}
    </div>
  );
}
