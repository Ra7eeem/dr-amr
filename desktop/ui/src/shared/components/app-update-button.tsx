'use client';

import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw, Download, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useAppLocale } from '@/shared/hooks/use-app-locale';

export function AppUpdateButton() {
  const { tr } = useAppLocale();
  const [isElectron, setIsElectron] = useState(false);
  const [status, setStatus] = useState<'idle' | 'checking' | 'up-to-date' | 'downloading' | 'ready' | 'error'>('idle');
  const [newVersion, setNewVersion] = useState<string>('');
  const [currentVersion, setCurrentVersion] = useState<string>('');
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleResetToIdle = () => {
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    resetTimerRef.current = setTimeout(() => setStatus('idle'), 4000);
  };

  useEffect(() => {
    if (typeof window !== 'undefined' && (window as any).electronAPI) {
      setIsElectron(true);
      const api = (window as any).electronAPI;
      const cleanups: Array<(() => void) | void> = [];

      if (api.getAppVersion) {
        api.getAppVersion().then((v: string) => setCurrentVersion(v)).catch(() => {});
      }

      if (api.onUpdateAvailable) {
        cleanups.push(
          api.onUpdateAvailable((info: any) => {
            if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
            setStatus('downloading');
            if (info?.version) setNewVersion(info.version);
          })
        );
      }

      if (api.onUpdateNotAvailable) {
        cleanups.push(
          api.onUpdateNotAvailable(() => {
            setStatus((prev) => (prev === 'checking' ? 'up-to-date' : prev));
            scheduleResetToIdle();
          })
        );
      }

      if (api.onUpdateError) {
        cleanups.push(
          api.onUpdateError((msg: string) => {
            setStatus('error');
            scheduleResetToIdle();
            if (msg) {
              toast.error(tr(`تعذر فحص التحديثات: ${msg}`, `Update check failed: ${msg}`));
            }
          })
        );
      }

      if (api.onUpdateProgress) {
        cleanups.push(
          api.onUpdateProgress((pct: number) => {
            setStatus('downloading');
            setDownloadProgress(pct);
          })
        );
      }

      if (api.onUpdateDownloaded) {
        cleanups.push(
          api.onUpdateDownloaded((info: any) => {
            if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
            setStatus('ready');
            if (info?.version) setNewVersion(info.version);
          })
        );
      }

      return () => {
        if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
        for (const fn of cleanups) {
          if (typeof fn === 'function') fn();
        }
      };
    }
  }, [tr]);

  const handleCheck = async () => {
    if (!isElectron) return;
    const api = (window as any).electronAPI;
    if (!api?.checkForUpdates) return;

    setStatus('checking');
    try {
      const res = await api.checkForUpdates();
      if (res?.status === 'success' && res?.isUpdateAvailable) {
        setStatus((prev) => (prev === 'ready' ? 'ready' : 'downloading'));
        if (res.updateInfo?.version) setNewVersion(res.updateInfo.version);
        toast.info(
          tr(
            `يتوفر تحديث جديد (v${res.updateInfo?.version || ''}) وجاري تحميله تلقائياً...`,
            `New update available (v${res.updateInfo?.version || ''}), downloading automatically...`
          )
        );
      } else if (res?.status === 'success') {
        setStatus('up-to-date');
        scheduleResetToIdle();
        toast.success(
          tr(
            `البرنامج مُحدّث إلى آخر إصدار بالفعل${currentVersion ? ` (v${currentVersion})` : ''}`,
            `App is already up to date${currentVersion ? ` (v${currentVersion})` : ''}`
          )
        );
      } else if (res?.status === 'dev') {
        setStatus('idle');
        toast.info(res.message || tr('التحديث التلقائي يعمل في النسخة المثبتة فقط', 'Auto-update runs only in packaged builds'));
      } else {
        setStatus('error');
        scheduleResetToIdle();
        toast.error(res?.message || tr('تعذر التحقق من التحديثات على GitHub', 'Failed to check GitHub for updates'));
      }
    } catch {
      setStatus('error');
      scheduleResetToIdle();
      toast.error(tr('تعذر الاتصال بخادم التحديثات', 'Failed to connect to update server'));
    }
  };

  const handleInstall = () => {
    if (!isElectron) return;
    const api = (window as any).electronAPI;
    if (api?.installUpdateNow) {
      api.installUpdateNow();
    }
  };

  if (!isElectron) return null;

  if (status === 'ready') {
    return (
      <button
        onClick={handleInstall}
        className="inline-flex items-center gap-1.5 h-8 px-3 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white rounded-full text-[11px] font-bold shadow-sm transition-all cursor-pointer"
        title={tr('اضغط لإعادة تشغيل البرنامج وتثبيت التحديث الجديد الآن', 'Click to restart the app and install the new update now')}
      >
        <Sparkles className="w-3.5 h-3.5" />
        <span>{tr(`تحديث جديد جاهز ${newVersion ? `(v${newVersion})` : ''} - اضغط للتطبيق 🚀`, `Update ready ${newVersion ? `(v${newVersion})` : ''} - Click to install 🚀`)}</span>
      </button>
    );
  }

  if (status === 'downloading') {
    return (
      <div className="inline-flex items-center gap-1.5 h-8 px-3 bg-amber-50 text-amber-700 border border-amber-200/80 rounded-full text-[11px] font-bold">
        <Download className="w-3.5 h-3.5 animate-bounce text-amber-600" />
        <span>
          {tr(
            `جاري تنزيل التحديث ${newVersion ? `(v${newVersion})` : ''} ${downloadProgress > 0 ? `${downloadProgress}%` : ''}...`,
            `Downloading update ${newVersion ? `(v${newVersion})` : ''} ${downloadProgress > 0 ? `${downloadProgress}%` : ''}...`
          )}
        </span>
      </div>
    );
  }

  if (status === 'checking') {
    return (
      <div className="inline-flex items-center gap-1.5 h-8 px-3 bg-slate-50 border border-slate-200/80 text-slate-600 rounded-full text-[11px] font-bold">
        <RefreshCw className="w-3 h-3 animate-spin text-[#0B7B5E]" />
        <span>{tr('جاري الفحص...', 'Checking...')}</span>
      </div>
    );
  }

  if (status === 'up-to-date') {
    return (
      <div className="inline-flex items-center gap-1.5 h-8 px-3 bg-emerald-50 text-[#074C3A] border border-emerald-200/80 rounded-full text-[11px] font-bold">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
        <span>{tr(`مُحدَّث ${currentVersion ? `(v${currentVersion})` : ''}`, `Up to date ${currentVersion ? `(v${currentVersion})` : ''}`)}</span>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <button
        onClick={handleCheck}
        className="inline-flex items-center gap-1.5 h-8 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 rounded-full text-[11px] font-bold transition-all cursor-pointer"
        title={tr('تعذر الفحص — اضغط لإعادة المحاولة', 'Check failed — click to retry')}
      >
        <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
        <span>{tr('تعذر الفحص', 'Check Failed')}</span>
      </button>
    );
  }

  return (
    <button
      onClick={handleCheck}
      className="inline-flex items-center gap-1.5 h-8 px-3 bg-slate-50/80 hover:bg-emerald-50 text-slate-600 hover:text-[#074C3A] border border-slate-200/80 hover:border-emerald-200 rounded-full text-[11px] font-bold transition-all cursor-pointer active:scale-95"
      title={tr('فحص وجود تحديثات جديدة للبرنامج من الإنترنت', 'Check online for new application updates')}
    >
      <RefreshCw className="w-3 h-3 text-[#0B7B5E]" />
      <span>{tr('فحص التحديثات', 'Check Updates')}</span>
    </button>
  );
}
