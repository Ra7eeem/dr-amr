'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';
import { useSession } from 'next-auth/react';
import { User, Phone } from 'lucide-react';
import { SidebarTrigger } from '@/shared/components/ui/sidebar';
import { AuthLanguageBtn } from '@/features/auth/components/auth-language-btn';
import { DashboardSignOutBtn } from './dashboard-sign-out-btn';
import { DoctorStatusBadge } from './doctor-status-badge';
import { RealtimeStatusBadge } from '@/shared/components/realtime-status-badge';
import { AppUpdateButton } from '@/shared/components/app-update-button';
import {
  ActiveHeaderPatient,
  getActiveHeaderPatient,
  subscribeActiveHeaderPatient,
} from '@/shared/utils/active-patient-header';
import { UserRole } from '../types';
import { ROLE_CONFIG } from '../constants';

interface DashboardHeaderProps {
  role: UserRole;
}

/**
 * شريط الرأس الموحد للوحة التحكم - مترجم بالكامل عبر next-intl
 * يتضمن الترحيب بالدور الحالي، شارة حالة الطبيب، زر تغيير اللغة المتجاوب،
 * قائمة الإشعارات التفاعلية مع شارة العداد، وزر تسجيل الخروج
 */
export function DashboardHeader({ role }: DashboardHeaderProps) {
  const t = useTranslations('Dashboard');
  const locale = useLocale();
  const pathname = usePathname();
  const isAr = locale === 'ar';
  const { data: session } = useSession();
  const config = ROLE_CONFIG[role] || ROLE_CONFIG.ADMIN;

  const [liveName, setLiveName] = useState<string | null>(null);
  const [activePatient, setActivePatient] = useState<ActiveHeaderPatient | null>(null);

  const isPatientPage = Boolean(
    pathname &&
      (/^\/dashboard\/examination\/[^/]+/.test(pathname) ||
        /^\/dashboard\/view-patients\/[^/]+/.test(pathname) ||
        /^\/dashboard\/patients\/[^/]+/.test(pathname) ||
        /^\/dashboard\/all-patients\/[^/]+/.test(pathname))
  );

  useEffect(() => {
    // استرجاع الاسم المحدث إذا وجد في الذاكرة المحلية
    if (typeof window !== 'undefined') {
      const cached = localStorage.getItem('clinic:user-display-name');
      if (cached) {
        setLiveName(cached);
      }
      setActivePatient(getActiveHeaderPatient());
    }

    const onProfileUpdated = (e: Event) => {
      const customEvent = e as CustomEvent<{ name?: string }>;
      const newName = customEvent.detail?.name;
      if (newName) {
        setLiveName(newName);
      }
    };

    window.addEventListener('clinic:user-profile-updated', onProfileUpdated);
    const unsubPatient = subscribeActiveHeaderPatient((patient) => {
      setActivePatient(patient);
    });
    return () => {
      window.removeEventListener('clinic:user-profile-updated', onProfileUpdated);
      unsubPatient();
    };
  }, []);

  const rawName = liveName || session?.user?.name;
  let dynamicGreeting = t(config.greetingKey);
  if (rawName) {
    if (role === 'DOCTOR') {
      const cleanDoctorName = isAr
        ? (rawName.startsWith('د.') || rawName.startsWith('د/') || rawName.startsWith('Dr.')
            ? rawName
            : `د. ${rawName}`)
        : (rawName.startsWith('Dr.')
            ? rawName
            : `Dr. ${rawName.replace(/^(د\.|د\/)\s*/, '')}`);
      dynamicGreeting = isAr ? `مرحباً ${cleanDoctorName}` : `Welcome, ${cleanDoctorName}`;
    } else if (role === 'ADMIN') {
      dynamicGreeting = isAr ? `مرحباً، ${rawName} (المدير)` : `Welcome, ${rawName} (Admin)`;
    } else {
      dynamicGreeting = isAr ? `مرحباً، ${rawName}` : `Welcome, ${rawName}`;
    }
  }

  return (
    <header className="w-full bg-white/95 backdrop-blur-md border-b border-slate-200/70 py-2.5 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sticky top-0 z-30 select-none shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
      {/* الجانب الأيمن (في RTL): زر فتح/طي الـ Sidebar + اسم المريض (عند فتح ملفه/كشفه) أو الترحيب بالدور */}
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
        <SidebarTrigger className="w-8 h-8 text-slate-600 hover:text-[#074C3A] hover:bg-emerald-50/80 rounded-full shrink-0 transition-colors" />

        <span
          className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black bg-[#074C3A]/10 text-[#074C3A] border border-[#074C3A]/20 shrink-0"
          title={isAr ? 'ميدورا الدكتور عمرو' : 'Medora Dr. Amr'}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#0B7B5E]" />
          <span>{isAr ? 'ميدورا الدكتور عمرو' : 'Medora · Dr. Amr'}</span>
        </span>

        {isPatientPage && activePatient?.name ? (
          <Link
            href={
              activePatient.id
                ? role === 'DOCTOR'
                  ? `/dashboard/view-patients/${activePatient.id}`
                  : `/dashboard/patients/${activePatient.id}`
                : '#'
            }
            className="h-8 text-xs sm:text-sm font-black text-[#074C3A] hover:text-[#0B7B5E] tracking-tight truncate inline-flex items-center gap-2 transition-colors group cursor-pointer bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200/70 px-3 rounded-full"
            title={activePatient.name}
          >
            <User className="w-3.5 h-3.5 text-[#0B7B5E] shrink-0" />
            <span className="truncate">{activePatient.name}</span>
            {activePatient.fileNumber && (
              <span className="text-[11px] font-mono font-black text-[#0B7B5E] bg-white px-2 py-0.2 rounded-full border border-emerald-200/80 shrink-0 hidden sm:inline-block">
                #{activePatient.fileNumber}
              </span>
            )}
            {activePatient.phone && (
              <span
                dir="ltr"
                className="text-[11px] font-mono font-bold text-slate-600 bg-white/90 px-2 py-0.2 rounded-full border border-slate-200/80 shrink-0 hidden md:inline-flex items-center gap-1"
              >
                <Phone className="w-2.5 h-2.5 text-[#0B7B5E]" />
                <span>{activePatient.phone}</span>
              </span>
            )}
          </Link>
        ) : (
          <Link
            href="/dashboard/profile"
            className="text-xs sm:text-sm font-black text-[#0B241D] hover:text-[#0B7B5E] tracking-tight truncate inline-flex items-center gap-1.5 transition-colors group cursor-pointer"
            title={isAr ? 'الملف الشخصي' : 'Profile'}
          >
            <span>{dynamicGreeting}</span>
          </Link>
        )}
      </div>

      {/* الجانب الأيسر (في RTL): عناصر حالة هادئة ومتناسقة + زر لغة مصغر + زر الخروج */}
      <div className="flex items-center gap-2 shrink-0">
        {/* زر التحديث التلقائي المباشر */}
        <AppUpdateButton />

        {/* شارة حالة الاتصال اللحظي بالشبكة / السيرفر */}
        <RealtimeStatusBadge />

        {/* شارة حالة الطبيب اللحظية (تظهر للطبيب والاستقبال بلون هادئ وتستجيب فوراً لأي تغيير) */}
        {config.showDoctorStatus && (
          <DoctorStatusBadge
            interactive={role === 'DOCTOR'}
            className="hidden sm:inline-flex"
          />
        )}

        <div className="h-4 w-px bg-slate-200/80 hidden sm:block mx-0.5" />

        {/* زر تبديل اللغة المصغر */}
        <AuthLanguageBtn compact className="inline-flex" />

        {/* زر تسجيل الخروج من لوحة التحكم */}
        <DashboardSignOutBtn />
      </div>
    </header>
  );
}
