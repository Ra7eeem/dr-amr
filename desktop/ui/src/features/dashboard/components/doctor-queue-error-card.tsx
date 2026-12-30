'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { AlertCircle, RefreshCw, LogOut } from 'lucide-react';
import { subscribeClinicRealtimeState } from '@/shared/utils/clinic-realtime-bus';

interface DoctorQueueErrorCardProps {
  title: string;
  message: string;
  dir: 'rtl' | 'ltr';
  retryLabel: string;
  reloginLabel: string;
  autoRetryHint: string;
}

export function DoctorQueueErrorCard({
  title,
  message,
  dir,
  retryLabel,
  reloginLabel,
  autoRetryHint,
}: DoctorQueueErrorCardProps) {
  const router = useRouter();
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const handleHardRetry = () => {
    setIsRetrying(true);
    if (typeof window !== 'undefined') {
      window.location.reload();
    } else {
      router.refresh();
    }
  };

  // إعادة محاولة تلقائية في الخلفية عند استعادة الاتصال بالخادم أو كل بضع ثوانٍ
  useEffect(() => {
    const unsubscribe = subscribeClinicRealtimeState((state) => {
      if (state === 'connected') {
        router.refresh();
      }
    });

    if (retryCount >= 6) {
      return () => unsubscribe();
    }

    const delayMs = retryCount < 2 ? 2500 : 5000;
    const timer = setTimeout(() => {
      setRetryCount((c) => c + 1);
      router.refresh();
    }, delayMs);

    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [retryCount, router]);

  return (
    <div
      className="bg-red-50 border-2 border-red-200 rounded-3xl p-8 text-center text-red-900 shadow-sm max-w-lg mx-auto my-12 animate-in fade-in-50"
      dir={dir}
    >
      <div className="w-14 h-14 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4 shadow-2xs">
        <AlertCircle className="w-7 h-7" />
      </div>
      <h3 className="text-xl font-black mb-2">{title}</h3>
      <p className="text-xs text-red-700 mb-3 leading-relaxed">{message}</p>
      {retryCount < 6 && (
        <p className="text-[11px] font-bold text-red-600/80 mb-5 flex items-center justify-center gap-1.5">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span>{autoRetryHint}</span>
        </p>
      )}
      <div className="flex items-center justify-center gap-2.5 flex-wrap">
        <button
          type="button"
          onClick={handleHardRetry}
          disabled={isRetrying}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-all shadow-sm cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${isRetrying ? 'animate-spin' : ''}`} />
          <span>{retryLabel}</span>
        </button>
        <button
          type="button"
          onClick={() => void signOut({ callbackUrl: '/auth/login' })}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-red-100/70 text-red-800 border border-red-200 font-bold text-xs transition-all cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{reloginLabel}</span>
        </button>
      </div>
    </div>
  );
}
