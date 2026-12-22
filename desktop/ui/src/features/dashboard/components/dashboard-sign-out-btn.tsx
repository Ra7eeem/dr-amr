'use client';

import React, { useTransition } from 'react';
import { LogOut, Loader2 } from 'lucide-react';
import { signOut } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

interface DashboardSignOutBtnProps {
  className?: string;
}

/**
 * زر تسجيل الخروج الأنيق لشريط رأس لوحة التحكم مترجم عبر next-intl
 */
export function DashboardSignOutBtn({ className }: DashboardSignOutBtnProps) {
  const [isPending, startTransition] = useTransition();
  const t = useTranslations('Dashboard');

  const handleSignOut = () => {
    startTransition(async () => {
      await signOut({
        callbackUrl: '/auth/login',
      });
    });
  };

  const title = t('signOut');

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={isPending}
      className={cn(
        'w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-rose-600 bg-slate-50/80 hover:bg-rose-50 border border-slate-200/80 hover:border-rose-200 transition-all duration-200 active:scale-95 cursor-pointer disabled:opacity-50 disabled:pointer-events-none',
        className
      )}
      aria-label={title}
      title={title}
    >
      {isPending ? (
        <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
      ) : (
        <LogOut className="w-4 h-4" />
      )}
    </button>
  );
}
