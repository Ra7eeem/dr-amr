'use client';

import React from 'react';
import { useClinicRealtime } from '../hooks/use-clinic-realtime';
import { useAppLocale } from '@/shared/hooks/use-app-locale';

export function RealtimeStatusBadge() {
  const { status } = useClinicRealtime();
  const { tr } = useAppLocale();

  return (
    <div className="inline-flex items-center gap-1.5 h-8 px-3 text-[11px] font-bold rounded-full bg-slate-50/80 border border-slate-200/80 select-none">
      <span
        className={`inline-block w-2 h-2 rounded-full ${
          status === 'connected'
            ? 'bg-emerald-500 animate-pulse'
            : status === 'connecting'
            ? 'bg-amber-400 animate-pulse'
            : 'bg-rose-400'
        }`}
      />
      <span className="text-slate-600">
        {status === 'connected'
          ? tr('متصل لحظياً', 'Live Connected')
          : status === 'connecting'
          ? tr('جارٍ الاتصال...', 'Connecting...')
          : tr('غير متصل بالخادم', 'Offline')}
      </span>
    </div>
  );
}

