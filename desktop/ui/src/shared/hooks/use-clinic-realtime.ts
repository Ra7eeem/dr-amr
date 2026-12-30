'use client';

import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { saveStoredPricing } from '@/features/pricing/pricing-storage';
import {
  DoctorLiveStatus,
  broadcastDoctorStatusChange,
  subscribeDoctorStatusChange,
  updateDoctorStatusCache,
} from '@/shared/utils/doctor-status-sync';
import {
  publishClinicChatMessage,
  publishClinicChatRead,
  publishClinicRealtimeState,
} from '@/shared/utils/clinic-realtime-bus';

export type RealtimeStatus = 'connected' | 'connecting' | 'disconnected';

export function useClinicRealtime() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [status, setStatus] = useState<RealtimeStatus>('connecting');
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    let active = true;
    let hasConnectedOnce = false;
    let isConnecting = false;
    let retryAttempt = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    let routerRefreshTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleRouterRefresh = () => {
      if (!active) return;
      if (routerRefreshTimer) clearTimeout(routerRefreshTimer);
      routerRefreshTimer = setTimeout(() => {
        if (active) router.refresh();
      }, 450);
    };

    const updateStatus = (next: RealtimeStatus) => {
      if (!active) return;
      setStatus(next);
      publishClinicRealtimeState(next);
    };
    publishClinicRealtimeState('connecting');

    const unsubscribeDoctorSync = subscribeDoctorStatusChange((payload) => {
      updateDoctorStatusCache(queryClient, payload);
    });

    const destroySocket = () => {
      if (socketRef.current) {
        try {
          socketRef.current.removeAllListeners();
          socketRef.current.disconnect();
        } catch {}
        socketRef.current = null;
      }
    };

    const scheduleReconnectWithFreshTicket = (delayOverrideMs?: number) => {
      if (!active) return;
      if (retryTimer) clearTimeout(retryTimer);
      const delay =
        typeof delayOverrideMs === 'number'
          ? delayOverrideMs
          : Math.min(10_000, 1500 * Math.pow(1.6, Math.min(retryAttempt, 5)));
      retryAttempt += 1;
      retryTimer = setTimeout(() => {
        retryTimer = null;
        if (active) {
          void initSocket();
        }
      }, delay);
    };

    async function initSocket() {
      if (!active || isConnecting) return;
      isConnecting = true;
      destroySocket();
      try {
        // 1. Fetch a FRESH one-time authentication ticket on every connect/reconnect
        const ticketRes = await fetch('/api/realtime/ticket', {
          method: 'POST',
          cache: 'no-store',
        });
        if (!ticketRes.ok) {
          updateStatus('disconnected');
          isConnecting = false;
          // If 401, retry slower (10s) in case backend just recovered; otherwise fast backoff
          scheduleReconnectWithFreshTicket(ticketRes.status === 401 ? 10_000 : undefined);
          return;
        }

        const ticketData = await ticketRes.json();
        const ticket = ticketData.payload?.ticket;

        if (!active) {
          isConnecting = false;
          return;
        }

        if (!ticket) {
          updateStatus('disconnected');
          isConnecting = false;
          scheduleReconnectWithFreshTicket();
          return;
        }

        const rawSocketUrl = ticketData.socketUrl || process.env.NEXT_PUBLIC_SOCKET_URL || '';
        const isLocalhostSocket = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(rawSocketUrl);
        const browserHost = typeof window !== 'undefined' ? window.location.hostname : '';
        const isRemoteBrowser =
          browserHost && browserHost !== '127.0.0.1' && browserHost !== 'localhost';
        const socketUrl =
          isLocalhostSocket && isRemoteBrowser
            ? `${window.location.protocol}//${browserHost}:4010`
            : rawSocketUrl ||
              (typeof window !== 'undefined'
                ? `${window.location.protocol}//${window.location.hostname}:4010`
                : 'http://127.0.0.1:4010');

        // Disable built-in stale-ticket auto-reconnect; we manually reconnect with a FRESH ticket
        const socket = io(socketUrl, {
          auth: { ticket },
          transports: ['websocket', 'polling'],
          reconnection: false,
        });

        if (!active) {
          socket.disconnect();
          isConnecting = false;
          return;
        }

        socketRef.current = socket;
        isConnecting = false;

        // 2. Real-Time Event Handlers (مجمعة بـ debounce لتجنب تكدس router.refresh عند تتابع الأحداث)
        const handleRefresh = (payload?: any) => {
          if (!active) return;
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('clinic:queue-changed', { detail: payload }));
            window.dispatchEvent(new CustomEvent('clinic:revenue-updated', { detail: payload }));
          }
          if (refreshTimer) clearTimeout(refreshTimer);
          refreshTimer = setTimeout(() => {
            if (!active) return;
            queryClient.invalidateQueries({ queryKey: ['queue'] });
            queryClient.invalidateQueries({ queryKey: ['appointments'] });
            queryClient.invalidateQueries({ queryKey: ['doctors'] });
            queryClient.invalidateQueries({ queryKey: ['doctor-status'] });
            queryClient.invalidateQueries({ queryKey: ['doctor-revenue'] });
            queryClient.invalidateQueries({ queryKey: ['payments'] });
            scheduleRouterRefresh();
          }, 200);
        };

        socket.on('connect', () => {
          if (active) {
            retryAttempt = 0;
            updateStatus('connected');
            // نحدث البيانات فقط عند إعادة الاتصال بعد انقطاع، لتفادي إعادة التحميل المزدوج عند فتح الصفحة
            if (hasConnectedOnce) {
              handleRefresh();
            }
            hasConnectedOnce = true;
          }
        });

        socket.on('disconnect', () => {
          if (!active) return;
          updateStatus('connecting');
          scheduleReconnectWithFreshTicket(1500);
        });

        socket.on('connect_error', () => {
          if (!active) return;
          updateStatus('disconnected');
          scheduleReconnectWithFreshTicket();
        });

        socket.on('queue:updated', handleRefresh);

        socket.on('queue:next_patient', (payload: any) => {
          handleRefresh();
          if (payload?.patientName) {
            const isAr = typeof document !== 'undefined' ? document.documentElement.lang === 'ar' : true;
            toast.info(
              isAr
                ? `المريض التالي: ${payload.patientName} (رقم ${payload.queueNumber})`
                : `Next patient: ${payload.patientName} (#${payload.queueNumber})`,
              { duration: 5000 }
            );
          }
        });

        socket.on('appointment:created', handleRefresh);

        socket.on('appointment:updated', (payload: any) => {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('clinic:appointment-updated', { detail: payload }));
          }
          handleRefresh(payload);
        });

        socket.on('patient:updated', (payload: any) => {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('clinic:patient-updated', { detail: payload }));
          }
          queryClient.invalidateQueries({ queryKey: ['patients'] });
          queryClient.invalidateQueries({ queryKey: ['patient'] });
          queryClient.invalidateQueries({ queryKey: ['queue'] });
          queryClient.invalidateQueries({ queryKey: ['appointments'] });
          handleRefresh();
        });

        socket.on('appointment:status_changed', (payload: any) => {
          handleRefresh(payload);
          if (payload?.status === 'IN_PROGRESS') {
            const isAr = typeof document !== 'undefined' ? document.documentElement.lang === 'ar' : true;
            toast.info(
              isAr
                ? 'تم إدخال مريض جديد لغرفة الكشف 🚪'
                : 'A patient has entered the examination room 🚪'
            );
          }
        });

        socket.on(
          'doctor:status_changed',
          (payload?: { doctorId?: string; status?: DoctorLiveStatus; timestamp?: string }) => {
            if (payload?.status) {
              const synced = {
                doctorId: payload.doctorId,
                status: payload.status,
                updatedAt: payload.timestamp || new Date().toISOString(),
              };
              updateDoctorStatusCache(queryClient, synced);
              broadcastDoctorStatusChange(synced);
            }
            queryClient.invalidateQueries({ queryKey: ['doctor-status'] });
          }
        );

        socket.on('examination:completed', handleRefresh);

        socket.on('payment:recorded', (payload: any) => {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('clinic:revenue-updated', { detail: payload }));
            window.dispatchEvent(new CustomEvent('clinic:queue-changed', { detail: payload }));
          }
          queryClient.invalidateQueries({ queryKey: ['queue'] });
          queryClient.invalidateQueries({ queryKey: ['payments'] });
          queryClient.invalidateQueries({ queryKey: ['appointments'] });
          queryClient.invalidateQueries({ queryKey: ['doctor-revenue'] });
          scheduleRouterRefresh();
        });

        socket.on('revenue:updated', handleRefresh);

        socket.on('pricing:updated', (payload: any) => {
          if (Array.isArray(payload?.items) && payload.items.length > 0) {
            saveStoredPricing(payload.items, true);
          }
          queryClient.invalidateQueries({ queryKey: ['pricing'] });
        });

        socket.on('chat:message', (newMsg: any) => {
          if (newMsg?.id) {
            publishClinicChatMessage(newMsg);
          }
        });

        socket.on('chat:read', (receipt: any) => {
          if (Array.isArray(receipt?.messageIds) && receipt.messageIds.length > 0) {
            publishClinicChatRead(receipt);
          }
        });
      } catch (err) {
        isConnecting = false;
        updateStatus('disconnected');
        scheduleReconnectWithFreshTicket();
      }
    }

    initSocket();

    // استعادة الاتصال تلقائياً فور عودة الشبكة أو الاستيقاظ من وضع السكون (Sleep/Hibernate)
    const handleWakeOrOnline = () => {
      if (!active) return;
      if (!socketRef.current?.connected) {
        retryAttempt = 0;
        scheduleReconnectWithFreshTicket(400);
      }
    };
    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        handleWakeOrOnline();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleWakeOrOnline);
      window.addEventListener('focus', handleWakeOrOnline);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      if (refreshTimer) clearTimeout(refreshTimer);
      if (routerRefreshTimer) clearTimeout(routerRefreshTimer);
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleWakeOrOnline);
        window.removeEventListener('focus', handleWakeOrOnline);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      unsubscribeDoctorSync();
      destroySocket();
    };
  }, [queryClient, router]);

  return { status };
}

