'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import {
  MessageSquare,
  Send,
  Minus,
  Sparkles,
  Stethoscope,
  KeyRound,
  Shield,
  Circle,
  Volume2,
  VolumeX,
  Clock,
  Check,
  CheckCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import type { ChatMessageItem } from '../apis/chat.action';
import { NafsIcon } from '@/shared/components/nafs-logo';
import { useAppLocale } from '@/shared/hooks/use-app-locale';
import {
  publishClinicChatMessage,
  publishClinicChatRead,
  subscribeClinicChatMessages,
  subscribeClinicChatRead,
  subscribeClinicRealtimeState,
  type ChatReadReceiptEvent,
} from '@/shared/utils/clinic-realtime-bus';

type UiChatMessage = ChatMessageItem & {
  _optimistic?: boolean;
};

interface PendingOptimisticEntry {
  tempId: string;
  senderId: string;
  message: string;
}

const LAST_SEEN_STORAGE_PREFIX = 'clinic_chat_last_seen_at_';

// ─── Web Audio API Notification Sound (إعادة استخدام AudioContext لسرعة واستقرار أعلى) ───
function playClinicChime(audioCtxRef: React.MutableRefObject<AudioContext | null>) {
  if (typeof window === 'undefined') return;
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioContextClass();
    }

    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(659.25, now);
    gain1.gain.setValueAtTime(0.11, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.14);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, now + 0.08);
    gain2.gain.setValueAtTime(0.14, now + 0.08);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.08);
    osc2.stop(now + 0.32);
  } catch {
    // ignore audio failure
  }
}

export function ClinicChatWidget() {
  const { isAr, dir, tr } = useAppLocale();
  const { data: session, status: sessionStatus } = useSession();
  const currentUserRole = ((session?.user as any)?.role || 'DOCTOR') as
    | 'DOCTOR'
    | 'RECEPTION'
    | 'RECEPTIONIST'
    | 'ADMIN';
  const currentUserId = (session?.user as any)?.id || '';
  const currentUserName = session?.user?.name || tr('مستخدم', 'User');

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<UiChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const chatContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const isOpenRef = useRef(isOpen);
  const soundEnabledRef = useRef(soundEnabled);
  const currentUserIdRef = useRef(currentUserId);
  const isConnectedRef = useRef(isConnected);
  const messagesRef = useRef<UiChatMessage[]>(messages);
  const hasLoadedInitialRef = useRef(false);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const pendingOptimisticRef = useRef<PendingOptimisticEntry[]>([]);
  const prevOpenStateRef = useRef(false);
  const isMarkingReadRef = useRef(false);
  const queuedMarkReadRef = useRef(false);

  isOpenRef.current = isOpen;
  soundEnabledRef.current = soundEnabled;
  currentUserIdRef.current = currentUserId;
  isConnectedRef.current = isConnected;
  messagesRef.current = messages;

  const applyReadReceipt = useCallback((receipt: ChatReadReceiptEvent) => {
    if (!Array.isArray(receipt?.messageIds) || receipt.messageIds.length === 0) return;
    const idSet = new Set(receipt.messageIds);
    setMessages((prev) => {
      let changed = false;
      const next = prev.map((msg) => {
        if (idSet.has(msg.id) && !msg.isRead) {
          changed = true;
          return {
            ...msg,
            isRead: true,
            readAt: receipt.readAt || msg.readAt || new Date().toISOString(),
            readById: receipt.readById || msg.readById || null,
            readByName: receipt.readByName || msg.readByName || null,
          };
        }
        return msg;
      });
      return changed ? next : prev;
    });
  }, []);

  const markForeignMessagesRead = useCallback(
    async (force = false) => {
      if (!isOpenRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const myId = currentUserIdRef.current;
      if (!myId) return;

      if (!force) {
        const hasUnreadForeign = messagesRef.current.some(
          (m) => !m._optimistic && m.senderId && m.senderId !== myId && !m.isRead
        );
        if (!hasUnreadForeign) return;
      }

      if (isMarkingReadRef.current) {
        queuedMarkReadRef.current = true;
        return;
      }

      isMarkingReadRef.current = true;
      try {
        const res = await fetch('/api/chat/read', { method: 'POST' });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.status && data?.payload?.updatedCount > 0) {
          const receipt: ChatReadReceiptEvent = {
            messageIds: data.payload.messageIds,
            readById: myId,
            readByName: data.payload.readByName || currentUserName,
            readAt: data.payload.readAt || new Date().toISOString(),
          };
          applyReadReceipt(receipt);
          publishClinicChatRead(receipt, true);
        }
      } catch {
        // Silent fallback on read-receipt sync failure
      } finally {
        isMarkingReadRef.current = false;
        if (queuedMarkReadRef.current) {
          queuedMarkReadRef.current = false;
          if (isOpenRef.current) {
            void markForeignMessagesRead(true);
          }
        }
      }
    },
    [applyReadReceipt, currentUserName]
  );

  const getLastSeenKey = useCallback(
    () => `${LAST_SEEN_STORAGE_PREFIX}${currentUserIdRef.current || 'default'}`,
    []
  );

  const markChatReadNow = useCallback(
    (latestTimestamp?: string) => {
      setUnreadCount(0);
      if (typeof window === 'undefined') return;
      try {
        const ts = latestTimestamp ? Date.parse(latestTimestamp) || Date.now() : Date.now();
        localStorage.setItem(getLastSeenKey(), String(ts));
      } catch {}
    },
    [getLastSeenKey]
  );

  // استرجاع تفضيل الصوت وتنظيف AudioContext عند التفكيك
  useEffect(() => {
    try {
      const saved = localStorage.getItem('nafs_chat_sound');
      if (saved !== null) {
        setSoundEnabled(saved === 'true');
      }
    } catch {}

    return () => {
      try {
        audioCtxRef.current?.close();
      } catch {}
    };
  }, []);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('nafs_chat_sound', String(next));
      } catch {}
      if (next) playClinicChime(audioCtxRef);
      return next;
    });
  };

  // طلب إذن إشعارات النظام عند فتح الشات
  const requestNotificationPermission = useCallback(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    }
  }, []);

  // إشعار وصول رسالة جديدة من الطرف الآخر
  const notifyForeignMessage = useCallback(
    (newMsg: ChatMessageItem) => {
      if (soundEnabledRef.current) {
        playClinicChime(audioCtxRef);
      }

      const isHiddenOrClosed =
        !isOpenRef.current || (typeof document !== 'undefined' && document.hidden);
      if (
        isHiddenOrClosed &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          const notif = new Notification(
            tr(
              `ميدورا · رسالة جديدة من ${newMsg.senderName}`,
              `Medora · New message from ${newMsg.senderName}`
            ),
            {
              body: newMsg.message,
              icon: '/app-icon.png',
            }
          );
          notif.onclick = () => {
            window.focus();
            setIsOpen(true);
            markChatReadNow(newMsg.createdAt);
          };
        } catch {}
      }

      if (!isOpenRef.current) {
        setUnreadCount((c) => c + 1);
        const preview =
          newMsg.message.length > 35 ? `${newMsg.message.slice(0, 35)}...` : newMsg.message;
        toast.info(
          tr(
            `رسالة جديدة من ${newMsg.senderName}: "${preview}"`,
            `New message from ${newMsg.senderName}: "${preview}"`
          ),
          {
            action: {
              label: tr('عرض المحادثة', 'Open Chat'),
              onClick: () => {
                setIsOpen(true);
                markChatReadNow(newMsg.createdAt);
              },
            },
            duration: 5000,
          }
        );
      } else {
        markChatReadNow(newMsg.createdAt);
      }
    },
    [markChatReadNow, tr]
  );

  // دمج رسالة واردة فورية مع الرسائل المتفائلة ومنع التكرار تماماً
  const ingestIncomingMessage = useCallback(
    (incoming: ChatMessageItem) => {
      if (!incoming?.id) return;
      if (seenMessageIdsRef.current.has(incoming.id)) return;
      seenMessageIdsRef.current.add(incoming.id);

      const pendingList = pendingOptimisticRef.current;
      const matchIdx = pendingList.findIndex(
        (p) => p.senderId === incoming.senderId && p.message === incoming.message
      );
      let matchedTempId: string | null = null;
      if (matchIdx !== -1) {
        matchedTempId = pendingList[matchIdx].tempId;
        pendingList.splice(matchIdx, 1);
      }

      setMessages((prev) => {
        if (prev.some((m) => m.id === incoming.id)) {
          return matchedTempId ? prev.filter((m) => m.id !== matchedTempId) : prev;
        }
        if (matchedTempId) {
          let replaced = false;
          const next = prev.map((m) => {
            if (m.id === matchedTempId) {
              replaced = true;
              return incoming;
            }
            return m;
          });
          return replaced ? next : [...prev, incoming];
        }
        return [...prev, incoming];
      });

      if (incoming.senderId !== currentUserIdRef.current) {
        notifyForeignMessage(incoming);
        if (
          isOpenRef.current &&
          (typeof document === 'undefined' || document.visibilityState === 'visible')
        ) {
          void markForeignMessagesRead(true);
        }
      } else if (isOpenRef.current) {
        markChatReadNow(incoming.createdAt);
      }
    },
    [markChatReadNow, markForeignMessagesRead, notifyForeignMessage]
  );

  // جلب الرسائل عبر API route السريع
  const fetchMessages = useCallback(async () => {
    try {
      const res = await fetch('/api/chat/messages', {
        method: 'GET',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!data?.status || !Array.isArray(data.payload)) return;

      const serverItems: ChatMessageItem[] = data.payload;
      const isInitialLoad = !hasLoadedInitialRef.current;
      const newlyArrivedForeign: ChatMessageItem[] = [];

      if (isInitialLoad) {
        hasLoadedInitialRef.current = true;
        for (const item of serverItems) {
          seenMessageIdsRef.current.add(item.id);
        }

        if (isOpenRef.current) {
          markChatReadNow(serverItems[serverItems.length - 1]?.createdAt);
        } else {
          // حساب الرسائل غير المقروءة فقط مقارنة بآخر مرة فُتح فيها الشات (بدل عد كل السجل التاريخي)
          let lastSeenAt = 0;
          try {
            const raw = localStorage.getItem(getLastSeenKey());
            if (raw) {
              lastSeenAt = Number(raw) || 0;
            } else {
              const now = Date.now();
              localStorage.setItem(getLastSeenKey(), String(now));
              lastSeenAt = now;
            }
          } catch {
            lastSeenAt = Date.now();
          }

          const initialUnread = serverItems.filter((m) => {
            if (m.senderId === currentUserIdRef.current) return false;
            const created = Date.parse(m.createdAt) || 0;
            return created > lastSeenAt;
          }).length;
          if (initialUnread > 0) {
            setUnreadCount(initialUnread);
          }
        }
      } else {
        for (const item of serverItems) {
          if (!seenMessageIdsRef.current.has(item.id)) {
            seenMessageIdsRef.current.add(item.id);
            if (item.senderId !== currentUserIdRef.current) {
              newlyArrivedForeign.push(item);
            }
          }
        }
      }

      setMessages((prev) => {
        const pendingStillWaiting = prev.filter(
          (m) => m._optimistic && !serverItems.some((s) => s.senderId === m.senderId && s.message === m.message)
        );
        return [...serverItems, ...pendingStillWaiting];
      });

      if (newlyArrivedForeign.length > 0) {
        const latest = newlyArrivedForeign[newlyArrivedForeign.length - 1];
        if (!isOpenRef.current) {
          if (soundEnabledRef.current) playClinicChime(audioCtxRef);
          setUnreadCount((c) => c + newlyArrivedForeign.length);
        } else {
          markChatReadNow(latest?.createdAt);
        }
      }

      if (
        isOpenRef.current &&
        (typeof document === 'undefined' || document.visibilityState === 'visible') &&
        serverItems.some(
          (item) => item.senderId && item.senderId !== currentUserIdRef.current && !item.isRead
        )
      ) {
        void markForeignMessagesRead(true);
      }
    } catch {
      // Fallback safely without crashing UI
    }
  }, [getLastSeenKey, markChatReadNow, markForeignMessagesRead]);

  // الاشتراك الموحد في حالة الاتصال اللحظي وبث الرسائل الفوري (بدون Socket مكرر)
  useEffect(() => {
    if (sessionStatus === 'loading') return;
    fetchMessages();

    let prevStatusConnected = false;
    const unsubState = subscribeClinicRealtimeState((state) => {
      const nextConnected = state === 'connected';
      setIsConnected(nextConnected);
      // عند استعادة الاتصال، نزامن أي رسائل فائتة فوراً
      if (nextConnected && !prevStatusConnected && hasLoadedInitialRef.current) {
        fetchMessages();
      }
      prevStatusConnected = nextConnected;
    });

    const unsubMessages = subscribeClinicChatMessages((newMsg) => {
      ingestIncomingMessage(newMsg);
    });

    const unsubRead = subscribeClinicChatRead((receipt) => {
      applyReadReceipt(receipt);
    });

    const handleVisibilityOrFocus = () => {
      if (isOpenRef.current && document.visibilityState === 'visible') {
        void markForeignMessagesRead();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    // Polling احتياطي فقط إذا انقطع الـ Socket وكانت الصفحة ظاهرة
    const pollInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (!isConnectedRef.current) {
        fetchMessages();
      }
    }, 15_000);

    return () => {
      clearInterval(pollInterval);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      unsubState();
      unsubMessages();
      unsubRead();
    };
  }, [
    applyReadReceipt,
    fetchMessages,
    ingestIncomingMessage,
    markForeignMessagesRead,
    sessionStatus,
  ]);

  // إغلاق الشات تلقائياً عند الضغط في أي مكان خارجه أو عند الضغط على Escape
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDownOutside = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (chatContainerRef.current && !chatContainerRef.current.contains(target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDownOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDownOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // تمرير سريع تلقائي للأسفل وتركيز حقل الكتابة عند الفتح أو وصول رسالة
  useEffect(() => {
    if (!isOpen) {
      prevOpenStateRef.current = false;
      return;
    }

    const justOpened = !prevOpenStateRef.current;
    prevOpenStateRef.current = true;

    const rafId = requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({
        behavior: justOpened ? 'auto' : 'smooth',
      });
    });

    if (justOpened) {
      markChatReadNow();
      requestNotificationPermission();
      void markForeignMessagesRead();
      fetchMessages();
      setTimeout(() => inputRef.current?.focus(), 40);
    }

    return () => cancelAnimationFrame(rafId);
  }, [
    messages.length,
    isOpen,
    markChatReadNow,
    markForeignMessagesRead,
    requestNotificationPermission,
    fetchMessages,
  ]);

  // قوالب الرسائل السريعة
  const doctorQuickTemplates = isAr
    ? [
        'أرسل المريض القادم 🩺',
        'محتاج ملف المريض 📋',
        'سأنتهي من الكشف بعد دقيقتين ⏱️',
        'استراحة 5 دقائق ☕',
        'يرجى تسوية حساب المريض 💳',
      ]
    : [
        'Send the next patient 🩺',
        'Need the patient file 📋',
        'Finishing exam in 2 minutes ⏱️',
        'Taking a 5-min break ☕',
        'Please settle patient billing 💳',
      ];

  const receptionQuickTemplates = isAr
    ? [
        'المريض القادم في الانتظار 👤',
        'مريض استشارة مستعجل ⚠️',
        'المريض جاهز للكشف ✅',
        'تم تسجيل مريض جديد 📝',
        'يرجى التأكيد على إنهاء الكشف 🔍',
      ]
    : [
        'Next patient is waiting 👤',
        'Urgent consultation waiting ⚠️',
        'Patient ready for exam ✅',
        'New patient registered 📝',
        'Please confirm exam completion 🔍',
      ];

  const quickTemplates =
    currentUserRole === 'DOCTOR' ? doctorQuickTemplates : receptionQuickTemplates;

  // إرسال متفائل فوري (0ms) بدون حظر إرسال رسائل متتالية
  const handleSend = async (textToSend?: string) => {
    const isTemplate = typeof textToSend === 'string';
    const text = (isTemplate ? textToSend : inputValue).trim();
    if (!text) return;

    if (!isTemplate) {
      setInputValue('');
    }

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const normalizedRole: ChatMessageItem['senderRole'] =
      currentUserRole === 'ADMIN'
        ? 'ADMIN'
        : currentUserRole === 'DOCTOR'
          ? 'DOCTOR'
          : 'RECEPTION';

    const optimisticMsg: UiChatMessage = {
      id: tempId,
      senderId: currentUserId,
      senderName: currentUserName,
      senderRole: normalizedRole,
      message: text,
      isRead: false,
      createdAt: new Date().toISOString(),
      _optimistic: true,
    };

    pendingOptimisticRef.current.push({
      tempId,
      senderId: currentUserId,
      message: text,
    });

    setMessages((prev) => [...prev, optimisticMsg]);
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    });

    try {
      const res = await fetch('/api/chat/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      });

      const data = await res.json().catch(() => null);
      if (res.ok && data?.status && data?.payload) {
        const saved: ChatMessageItem = data.payload;
        seenMessageIdsRef.current.add(saved.id);
        pendingOptimisticRef.current = pendingOptimisticRef.current.filter(
          (p) => p.tempId !== tempId
        );

        setMessages((prev) => {
          const alreadyHasSaved = prev.some((m) => m.id === saved.id);
          if (alreadyHasSaved) {
            return prev.filter((m) => m.id !== tempId);
          }
          return prev.map((m) => (m.id === tempId ? saved : m));
        });

        publishClinicChatMessage(saved, true);
        markChatReadNow(saved.createdAt);
      } else {
        throw new Error(data?.message || tr('فشل إرسال الرسالة', 'Failed to send message'));
      }
    } catch (err: any) {
      pendingOptimisticRef.current = pendingOptimisticRef.current.filter((p) => p.tempId !== tempId);
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      if (!isTemplate) {
        setInputValue((curr) => (curr ? curr : text));
      }
      toast.error(
        err?.message ||
          tr(
            'تعذر إرسال الرسالة، يرجى التحقق من الاتصال',
            'Unable to send message, please check connection'
          )
      );
    }
  };

  const formatMessageTime = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      return new Date(dateStr).toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  let lastOutgoingIndex = -1;
  let lastReadOutgoingIndex = -1;
  messages.forEach((m, index) => {
    if (m.senderId === currentUserId) {
      lastOutgoingIndex = index;
      if (!m._optimistic && m.isRead) {
        lastReadOutgoingIndex = index;
      }
    }
  });

  return (
    <div
      ref={chatContainerRef}
      className={`fixed bottom-5 ${isAr ? 'left-5' : 'right-5'} z-50 select-none print:hidden`}
      dir={dir}
    >
      {/* نافذة الشات المفتوحة */}
      {isOpen ? (
        <div className="bg-white rounded-3xl shadow-2xl border border-[#D0E5DC] w-[360px] sm:w-[410px] h-[530px] flex flex-col overflow-hidden animate-in fade-in-50 slide-in-from-bottom-6">
          {/* 1. ترويسة الشات بتصميم ميدورا الزمردي */}
          <div className="bg-gradient-to-r from-[#074C3A] to-[#0B7B5E] text-white p-3.5 flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2.5">
              <NafsIcon size={34} />
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-heading font-black text-sm text-white">
                    {tr('محادثة العيادة الفورية', 'Live Clinic Chat')}
                  </h3>
                  <span className="flex items-center gap-1 text-[10px] font-bold text-[#45DBA5] bg-[#074C3A]/70 px-1.5 py-0.5 rounded-full border border-[#45DBA5]/30">
                    <Circle
                      className={`w-1.5 h-1.5 ${
                        isConnected
                          ? 'fill-[#45DBA5] text-[#45DBA5] animate-pulse'
                          : 'fill-amber-300 text-amber-300'
                      }`}
                    />
                    <span>{isConnected ? tr('متصل فورياً', 'Live') : tr('تزامن نشط', 'Synced')}</span>
                  </span>
                </div>
                <p className="text-[11px] text-emerald-100 font-medium">
                  {tr(
                    'تواصل مباشر بين الطبيب ومكتب الاستقبال',
                    'Direct doctor & reception desk communication'
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleSound}
                className={`p-1.5 rounded-xl transition-all cursor-pointer ${
                  soundEnabled
                    ? 'text-emerald-200 hover:text-white hover:bg-white/10'
                    : 'text-rose-300 hover:text-rose-100 hover:bg-rose-500/20'
                }`}
                title={
                  soundEnabled
                    ? tr('تنبيهات الصوت مفعلة (اضغط للكتم)', 'Sound alerts on (click to mute)')
                    : tr('الصوت مكتوم (اضغط للتفعيل)', 'Sound muted (click to unmute)')
                }
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-xl hover:bg-white/10 text-emerald-100 hover:text-white transition-colors cursor-pointer"
                title={tr('تصغير المحادثة', 'Minimize chat')}
              >
                <Minus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 2. قوالب الرسائل السريعة بضغطة واحدة */}
          <div className="bg-[#F8FBF9] border-b border-[#D0E5DC] px-3 py-2 space-y-1">
            <div className="flex items-center gap-1 text-[10px] font-bold text-[#4A635B]">
              <Sparkles className="w-3 h-3 text-[#CB902B]" />
              <span>{tr('رسائل سريعة بنقرة واحدة:', 'One-click quick replies:')}</span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {quickTemplates.map((tmpl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSend(tmpl)}
                  className="px-2.5 py-1 rounded-xl bg-white border border-[#D0E5DC] hover:border-[#0B7B5E] hover:bg-[#E3F5EE] text-[#0B241D] hover:text-[#0B7B5E] text-[11px] font-bold transition-all whitespace-nowrap shadow-2xs cursor-pointer active:scale-95"
                >
                  {tmpl}
                </button>
              ))}
            </div>
          </div>

          {/* 3. صندوق عرض الرسائل */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#F8FBF9]">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[#4A635B] space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-[#E3F5EE] flex items-center justify-center text-[#0B7B5E]">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <p className="text-xs font-black text-[#0B241D]">
                  {tr('لا توجد رسائل سابقة', 'No previous messages')}
                </p>
                <p className="text-[11px] text-[#4A635B]">
                  {tr(
                    'ابدأ التواصل الفوري بين الطبيب والاستقبال لتنسيق دخول المرضى.',
                    'Start instant messaging between doctor and reception to coordinate patient flow.'
                  )}
                </p>
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isMe = msg.senderId === currentUserId;
                const isDoctor = msg.senderRole === 'DOCTOR';
                const isAdmin = msg.senderRole === 'ADMIN';
                const isLastReadOutgoing = isMe && idx === lastReadOutgoingIndex;
                const isLastUnreadOutgoing =
                  isMe && idx === lastOutgoingIndex && !msg._optimistic && !msg.isRead;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMe ? 'items-start' : 'items-end'}`}
                  >
                    <div className="flex items-center gap-1 text-[10px] text-[#4A635B] font-bold mb-1 px-1">
                      {isDoctor ? (
                        <span className="flex items-center gap-0.5 text-[#0B7B5E]">
                          <Stethoscope className="w-3 h-3" />
                          <span>
                            {msg.senderName} ({tr('طبيب', 'Doctor')})
                          </span>
                        </span>
                      ) : isAdmin ? (
                        <span className="flex items-center gap-0.5 text-[#074C3A]">
                          <Shield className="w-3 h-3" />
                          <span>
                            {msg.senderName} ({tr('إدارة', 'Admin')})
                          </span>
                        </span>
                      ) : (
                        <span className="flex items-center gap-0.5 text-[#0B7490]">
                          <KeyRound className="w-3 h-3" />
                          <span>
                            {msg.senderName} ({tr('استقبال', 'Reception')})
                          </span>
                        </span>
                      )}
                      <span>·</span>
                      <span className="font-mono text-[#8D9D97]">
                        {formatMessageTime(msg.createdAt)}
                      </span>
                      {isMe && (
                        msg._optimistic ? (
                          <span title={tr('جاري الإرسال...', 'Sending...')}>
                            <Clock className="w-2.5 h-2.5 text-slate-400" />
                          </span>
                        ) : msg.isRead ? (
                          <span
                            title={
                              msg.readAt
                                ? tr(
                                    `تمت المشاهدة (${formatMessageTime(msg.readAt)})`,
                                    `Seen (${formatMessageTime(msg.readAt)})`
                                  )
                                : tr('تمت المشاهدة', 'Seen')
                            }
                          >
                            <CheckCheck className="w-3.5 h-3.5 text-[#0284C7]" />
                          </span>
                        ) : (
                          <span title={tr('تم الإرسال (لم تُقرأ بعد)', 'Sent (unread)')}>
                            <Check className="w-3 h-3 text-[#8D9D97]" />
                          </span>
                        )
                      )}
                    </div>

                    <div
                      className={`max-w-[85%] p-3 rounded-2xl text-xs font-bold leading-relaxed shadow-2xs transition-opacity ${
                        msg._optimistic ? 'opacity-80' : 'opacity-100'
                      } ${
                        isMe
                          ? 'bg-[#0B7B5E] text-white rounded-es-xs'
                          : isDoctor
                            ? 'bg-[#E3F5EE] text-[#0B241D] border border-[#D0E5DC] rounded-ee-xs'
                            : 'bg-white text-[#0B241D] border border-[#D0E5DC] rounded-ee-xs'
                      }`}
                    >
                      {msg.message}
                    </div>

                    {isLastReadOutgoing && (
                      <div className="mt-1 px-1 flex items-center gap-1 text-[10px] font-bold text-[#0284C7]">
                        <CheckCheck className="w-3 h-3" />
                        <span>
                          {tr('تمت المشاهدة', 'Seen')}
                          {msg.readByName ? ` · ${msg.readByName}` : ''}
                          {msg.readAt ? ` (${formatMessageTime(msg.readAt)})` : ''}
                        </span>
                      </div>
                    )}

                    {isLastUnreadOutgoing && (
                      <div className="mt-1 px-1 flex items-center gap-1 text-[10px] font-bold text-[#8D9D97]">
                        <Check className="w-3 h-3" />
                        <span>{tr('تم الإرسال · لم تُقرأ بعد', 'Sent · Unread')}</span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* 4. حقل كتابة الرسالة */}
          <div className="p-3 bg-white border-t border-[#D0E5DC] flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={tr(
                'اكتب رسالة للاستقبال أو الطبيب...',
                'Write a message to reception or doctor...'
              )}
              className="flex-1 h-10 px-3.5 rounded-2xl border border-[#D0E5DC] bg-[#F8FBF9] text-xs font-bold text-[#0B241D] placeholder:text-[#8D9D97] focus:outline-none focus:border-[#0B7B5E] focus:bg-white transition-all"
            />
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={!inputValue.trim()}
              className="w-10 h-10 rounded-2xl bg-[#0B7B5E] hover:bg-[#09634C] active:scale-95 text-white flex items-center justify-center transition-all shadow-xs cursor-pointer disabled:opacity-40"
              title={tr('إرسال', 'Send')}
            >
              <Send className={`w-4 h-4 ${isAr ? '-scale-x-100' : ''}`} />
            </button>
          </div>
        </div>
      ) : (
        /* زر الشات العائم المصغر */
        <button
          type="button"
          onClick={() => {
            setIsOpen(true);
            markChatReadNow();
          }}
          className="group relative flex items-center gap-2.5 px-4 py-3 rounded-full bg-[#0B7B5E] hover:bg-[#09634C] text-white shadow-xl hover:shadow-2xl transition-all cursor-pointer border border-emerald-400/30 active:scale-95"
        >
          <div className="relative">
            <MessageSquare className="w-5 h-5 text-emerald-100 group-hover:scale-110 transition-transform" />
            {unreadCount > 0 && (
              <span className="absolute -top-2.5 -end-2.5 min-w-[20px] h-5 px-1 rounded-full bg-[#C0282E] text-white font-black text-[10px] flex items-center justify-center border-2 border-white shadow-md animate-bounce">
                {unreadCount > 9 ? '+9' : unreadCount}
              </span>
            )}
          </div>
          <span className="font-heading font-black text-xs">
            {tr('محادثة العيادة', 'Clinic Chat')} {unreadCount > 0 ? `(${unreadCount})` : ''}
          </span>
          <span
            className={`w-2 h-2 rounded-full ${
              isConnected ? 'bg-[#45DBA5] animate-pulse' : 'bg-amber-300'
            }`}
          />
        </button>
      )}
    </div>
  );
}
