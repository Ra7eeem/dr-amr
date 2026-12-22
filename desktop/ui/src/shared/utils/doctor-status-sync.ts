'use client';

import type { QueryClient } from '@tanstack/react-query';

export type DoctorLiveStatus = 'AVAILABLE' | 'WITH_PATIENT' | 'BREAK';

export interface DoctorStatusCachePayload {
  doctorId?: string;
  status: DoctorLiveStatus;
  updatedAt?: string;
}

const DOCTOR_STATUS_CHANNEL = 'clinic-doctor-status-sync';

/**
 * Updates all cached doctor-status queries immediately so every badge reflects the new state without waiting for a refetch.
 */
export function updateDoctorStatusCache(
  queryClient: QueryClient,
  payload: DoctorStatusCachePayload
) {
  const queries = queryClient.getQueryCache().findAll({ queryKey: ['doctor-status'] });
  for (const query of queries) {
    const pinnedDoctorId = query.queryKey[1] as string | undefined;
    if (
      pinnedDoctorId &&
      pinnedDoctorId !== 'current' &&
      payload.doctorId &&
      pinnedDoctorId !== payload.doctorId
    ) {
      continue;
    }

    queryClient.setQueryData(query.queryKey, (old: any) => ({
      ...(old || {}),
      doctorId: payload.doctorId || old?.doctorId || '',
      status: payload.status,
      updatedAt: payload.updatedAt || new Date().toISOString(),
    }));
  }
}

/**
 * Broadcasts doctor status updates across open Electron/browser windows on the same origin.
 */
export function broadcastDoctorStatusChange(payload: DoctorStatusCachePayload) {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel(DOCTOR_STATUS_CHANNEL);
    ch.postMessage(payload);
    ch.close();
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
}

/**
 * Subscribes to instant doctor status updates coming from sibling Electron/browser windows.
 */
export function subscribeDoctorStatusChange(
  onStatusChange: (payload: DoctorStatusCachePayload) => void
): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  let ch: BroadcastChannel | null = null;
  try {
    ch = new BroadcastChannel(DOCTOR_STATUS_CHANNEL);
    ch.onmessage = (event) => {
      const data = event.data as DoctorStatusCachePayload | undefined;
      if (data?.status) {
        onStatusChange(data);
      }
    };
  } catch {
    ch = null;
  }

  return () => {
    try {
      ch?.close();
    } catch {
      // Ignore cleanup errors
    }
  };
}
