'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { useAppLocale } from '@/shared/hooks/use-app-locale';

export interface ConfirmDialogOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'default';
}

interface PendingConfirmItem {
  options: ConfirmDialogOptions;
  resolve: (accepted: boolean) => void;
}

type QueueSubscriber = (item: PendingConfirmItem | null) => void;

const queue: PendingConfirmItem[] = [];
const subscribers = new Set<QueueSubscriber>();

function notifySubscribers() {
  const current = queue[0] ?? null;
  for (const sub of subscribers) {
    try {
      sub(current);
    } catch {
      // Ignore subscriber errors
    }
  }
}

/**
 * مربع تأكيد داخل التطبيق بديلاً لـ window.confirm لتجنب مشكلة فقدان التركيز (Focus Lock) في Electron على Windows
 */
export function appConfirm(input: string | ConfirmDialogOptions): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  const options: ConfirmDialogOptions =
    typeof input === 'string' ? { message: input } : input;

  return new Promise<boolean>((resolve) => {
    queue.push({ options, resolve });
    if (queue.length === 1) {
      notifySubscribers();
    }
  });
}

export function GlobalConfirmDialog() {
  const { dir, tr } = useAppLocale();
  const [current, setCurrent] = useState<PendingConfirmItem | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    subscribers.add(setCurrent);
    setCurrent(queue[0] ?? null);
    return () => {
      subscribers.delete(setCurrent);
    };
  }, []);

  useEffect(() => {
    if (current) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      const timer = setTimeout(() => {
        confirmBtnRef.current?.focus();
      }, 15);
      return () => clearTimeout(timer);
    }
  }, [current]);

  const handleDecision = (accepted: boolean) => {
    const activeItem = queue.shift();
    notifySubscribers();
    if (activeItem) {
      activeItem.resolve(accepted);
    }
    const prevEl = previousFocusRef.current;
    previousFocusRef.current = null;
    if (prevEl && typeof prevEl.focus === 'function' && document.contains(prevEl)) {
      requestAnimationFrame(() => {
        try {
          prevEl.focus();
        } catch {}
      });
    }
  };

  useEffect(() => {
    if (!current) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleDecision(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [current]);

  if (!current) return null;

  const {
    title,
    message,
    confirmText,
    cancelText,
    variant = 'danger',
  } = current.options;

  const isDanger = variant === 'danger';

  return (
    <div
      dir={dir}
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleDecision(false);
      }}
    >
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isDanger
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-emerald-100 text-[#074C3A]'
              }`}
            >
              {isDanger ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )}
            </div>
            <h3 className="text-sm font-black text-slate-900">
              {title || tr('تأكيد العملية', 'Confirm Action')}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => handleDecision(false)}
            className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center transition-colors cursor-pointer"
            aria-label={tr('إغلاق', 'Close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-5">
          <p className="text-xs sm:text-sm font-bold text-slate-700 leading-relaxed whitespace-pre-line">
            {message}
          </p>
        </div>

        <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => handleDecision(false)}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
          >
            {cancelText || tr('إلغاء', 'Cancel')}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            onClick={() => handleDecision(true)}
            className={`px-4 py-2 rounded-xl text-white text-xs font-black transition-all shadow-xs cursor-pointer active:scale-95 ${
              isDanger
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-[#0B7B5E] hover:bg-[#074C3A]'
            }`}
          >
            {confirmText || tr('تأكيد', 'Confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}
