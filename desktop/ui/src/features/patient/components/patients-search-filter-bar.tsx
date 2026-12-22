'use client';

import React, { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useDebouncedCallback } from 'use-debounce';
import { Search, Plus, AlertTriangle, Users, Loader2 } from 'lucide-react';
import { useAppLocale } from '@/shared/hooks/use-app-locale';
import { PatientFilterType } from '../types/patient';
import { CreatePatientModal } from './create-patient-modal';

interface PatientsSearchFilterBarProps {
  totalCount?: number;
}

export function PatientsSearchFilterBar({ totalCount }: PatientsSearchFilterBarProps) {
  const t = useTranslations('Patients');
  const { tr } = useAppLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const currentQuery = searchParams.get('q') || '';
  const currentFilter = (searchParams.get('filter') as PatientFilterType) || 'all';

  const [searchTerm, setSearchTerm] = useState(currentQuery);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // تحديث معايير البحث في الرابط بعد انتهاء المستخدم من الكتابة (Debounce 350ms)
  const debouncedSearch = useDebouncedCallback((val: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (val.trim()) {
      params.set('q', val.trim());
    } else {
      params.delete('q');
    }
    params.set('page', '1');
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  }, 350);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchTerm(val);
    debouncedSearch(val);
  };

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams(searchParams.toString());
    if (searchTerm.trim()) {
      params.set('q', searchTerm.trim());
    } else {
      params.delete('q');
    }
    params.set('page', '1');
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  };

  const handleFilterChange = (filter: PatientFilterType) => {
    const params = new URLSearchParams(searchParams.toString());
    if (filter === 'all') {
      params.delete('filter');
    } else {
      params.set('filter', filter);
    }
    params.set('page', '1');
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  };

  const filters: Array<{ id: PatientFilterType; label: string; icon?: React.ReactNode }> = [
    { id: 'all', label: tr('الكل', 'All') },
    {
      id: 'chronic',
      label: tr('مرض مزمن', 'Chronic Condition'),
      icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />,
    },
    { id: 'male', label: tr('ذكر', 'Male') },
    { id: 'female', label: tr('أنثى', 'Female') },
    { id: 'month', label: tr('زاروا هذا الشهر', 'Visited This Month') },
  ];

  return (
    <div className="space-y-4 select-none">
      {/* 1. رأس الصفحة: العنوان والعدد وزر إضافة مريض جديد */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="text-start">
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl sm:text-3xl font-black text-[#074C3A] tracking-tight">
              {t('title')}
            </h2>
            {typeof totalCount === 'number' && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#E3F5EE] text-[#0B7B5E] text-xs font-black border border-[#D0E5DC] font-sans">
                {totalCount}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            {t('subtitle')}
          </p>
        </div>

        {/* زر إضافة مريض جديد */}
        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0B7B5E] hover:bg-[#09634C] active:scale-95 text-white font-bold rounded-xl shadow-xs transition-all text-sm self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>{t('newPatient')}</span>
        </button>
      </div>

      {/* 2. شريط البحث مع زر بحث */}
      <form onSubmit={handleManualSearch} className="flex items-center gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={searchTerm}
            onChange={handleInputChange}
            placeholder={t('searchPlaceholder')}
            className="w-full h-11 ps-10 pe-4 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-bold text-[#074C3A] placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#0B7B5E] focus:ring-4 focus:ring-[#0B7B5E]/15 transition-all shadow-2xs"
          />
          <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          {isPending && (
            <Loader2 className="w-4 h-4 text-[#0B7B5E] animate-spin absolute end-3.5 top-1/2 -translate-y-1/2" />
          )}
        </div>

        <button
          type="submit"
          className="h-11 px-5 rounded-xl bg-[#0B7B5E] hover:bg-[#09634C] active:scale-95 text-white text-xs font-bold shadow-xs transition-all cursor-pointer shrink-0"
        >
          {tr('بحث', 'Search')}
        </button>
      </form>

      {/* 3. رقائق الفلترة (Filter Chips) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {filters.map((f) => {
          const isActive = currentFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => handleFilterChange(f.id)}
              className={`h-9 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 shadow-2xs ${
                isActive
                  ? 'bg-[#074C3A] text-white shadow-xs font-black'
                  : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              {f.icon}
              <span>{f.label}</span>
            </button>
          );
        })}
      </div>

      {/* نافذة تسجيل مريض جديد */}
      <CreatePatientModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
      />
    </div>
  );
}

