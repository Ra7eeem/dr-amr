'use client';

import React, { useTransition } from 'react';
import { useLocale } from 'next-intl';
import { setLocale } from '@/i18n/actions';
import { useRouter } from 'next/navigation';
import { Globe, ArrowLeftRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AuthLanguageBtnProps {
  className?: string;
  compact?: boolean;
}

/**
 * زر تبديل اللغة المتجاوب:
 * - في الوضع المصغر (الهيدر): أيقونة الكوكب + EN / AR بحجم مدمج ومريح للعين
 * - في الوضع الكامل: ⇄ ENGLISH / العربية
 */
export function AuthLanguageBtn({ className, compact = false }: AuthLanguageBtnProps) {
  const locale = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const isArabic = locale === 'ar';
  const targetLocale = isArabic ? 'en' : 'ar';
  const label = isArabic ? 'ENGLISH' : 'العربية';
  const shortLabel = targetLocale.toUpperCase(); // EN أو AR

  const handleToggle = () => {
    startTransition(async () => {
      await setLocale(targetLocale);
      router.refresh();
    });
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleToggle}
        disabled={isPending}
        aria-label={isArabic ? 'Switch to English' : 'التحويل إلى اللغة العربية'}
        title={isArabic ? 'Switch to English' : 'التحويل إلى اللغة العربية'}
        className={cn(
          'inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-full border border-slate-200/80 bg-slate-50/80 hover:bg-emerald-50 hover:border-emerald-200 text-[11px] font-black text-slate-600 hover:text-[#074C3A] transition-all select-none cursor-pointer active:scale-95',
          isPending && 'opacity-60 pointer-events-none',
          className
        )}
      >
        <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        <span className="font-mono tracking-wide">{shortLabel}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={isPending}
      aria-label={isArabic ? 'Switch to English' : 'التحويل إلى اللغة العربية'}
      title={isArabic ? 'Switch to English' : 'التحويل إلى اللغة العربية'}
      className={cn(
        'inline-flex items-center gap-1.5 sm:gap-2 border border-slate-300/80 rounded-lg px-2 sm:px-3 py-1.5 text-xs font-bold text-slate-800 bg-white hover:bg-slate-50 active:scale-95 transition-all select-none cursor-pointer shadow-2xs',
        isPending && 'opacity-60 pointer-events-none',
        className
      )}
    >
      {/* أيقونة الكوكب للشاشات الصغيرة */}
      <Globe className="w-3.5 h-3.5 text-slate-700 sm:hidden shrink-0" />

      {/* أيقونة التبديل للشاشات الكبيرة */}
      <ArrowLeftRight className="w-3.5 h-3.5 text-slate-700 hidden sm:inline-block shrink-0" />

      {/* أول حرفين للغة على الموبايل لتوفير المساحة */}
      <span className="sm:hidden font-black text-[11px] tracking-wider">
        {shortLabel}
      </span>

      {/* الاسم الكامل للغة على الشاشات العادية والكبيرة */}
      <span className="hidden sm:inline font-bold">
        {label}
      </span>
    </button>
  );
}
