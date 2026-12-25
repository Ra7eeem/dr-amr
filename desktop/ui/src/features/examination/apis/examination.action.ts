'use server';

import { cache } from 'react';
import { getNextAuthToken } from '@/shared/lib/utils/auth.util';
import { HEADERS } from '@/shared/constant/api.constant';
import { RESPONSES } from '@/shared/constant/api.responses';
import { revalidateAppointmentsCache } from '@/features/appointments/apis/appointment.action';
import { EntExaminationData } from '../types/ent-examination.types';

export interface AppointmentExaminationPayload {
  appointment: any;
  patient: any;
  doctor: any;
  visit: any;
  receptionNotes?: any[];
  previousVisits?: any[];
}

const fetchAppointmentExaminationCached = cache(
  async (appointmentId: string): Promise<ApiResponse<AppointmentExaminationPayload>> => {
    const token = await getNextAuthToken();
    if (!token?.accessToken) return RESPONSES.unauthorized;

    try {
      const res = await fetch(`${process.env.API_URL}/appointments/${appointmentId}`, {
        method: 'GET',
        headers: {
          ...HEADERS.JsonBody,
          ...HEADERS.authorize(token.accessToken),
        },
        cache: 'no-store',
      });

      const data = await res.json();
      return data;
    } catch (error) {
      console.error('getAppointmentExaminationAction error:', error);
      return { status: false, code: 500, message: 'فشل تحميل بيانات الكشف' };
    }
  }
);

/**
 * جلب بيانات الموعد والمريض والزيارة السابقة إن وجدت لبدء الكشف
 * (مخزّنة مؤقتاً ضمن نفس الطلب عبر React cache لتفادي الجلب المزدوج بين generateMetadata والصفحة)
 */
export async function getAppointmentExaminationAction(
  appointmentId: string
): Promise<ApiResponse<AppointmentExaminationPayload>> {
  return fetchAppointmentExaminationCached(appointmentId);
}

/**
 * حفظ بيانات كشف الباطنة والكلى بالكامل مع الروشتة
 */
export async function saveAppointmentExaminationAction(
  appointmentId: string,
  visitId: string,
  version: number,
  examData: EntExaminationData
): Promise<ApiResponse<any>> {
  const token = await getNextAuthToken();
  if (!token?.accessToken) return RESPONSES.unauthorized;

  try {
    const targetVisitId = (visitId && visitId !== 'undefined' && visitId.trim() !== '') ? visitId : appointmentId;
    if (!targetVisitId) {
      return { status: false, code: 400, message: 'معرف الزيارة أو الموعد غير متوفر' };
    }

    // 1. تحديث الزيارة ببيانات الكشف الكاملة (Auto-save)
    const patchRes = await fetch(`${process.env.API_URL}/visits/${targetVisitId}`, {
      method: 'PATCH',
      headers: {
        ...HEADERS.JsonBody,
        ...HEADERS.authorize(token.accessToken),
      },
      body: JSON.stringify({
        version,
        complaint: examData.complaint,
        diagnosis: examData.diagnosis,
        notes: examData.treatmentNotes,
        instructions: examData.operationNeeded,
        followUpDate: examData.followUpDate,
        entExamination: examData,
      }),
    });

    const patchData = await patchRes.json();
    if (!patchData.status) {
      return patchData;
    }

    const resolvedVisitId = patchData.payload?.id || patchData.payload?._id || targetVisitId;

    // 2. إذا كانت هناك أصناف روشتة صالحة، نحفظها أيضاً في نموذج Prescriptions
    const validItems = (examData.prescriptionItems || []).filter(
      (item) => item && item.drugName && item.drugName.trim().length > 0
    );

    if (validItems.length > 0 && resolvedVisitId) {
      await fetch(`${process.env.API_URL}/visits/${resolvedVisitId}/prescriptions`, {
        method: 'POST',
        headers: {
          ...HEADERS.JsonBody,
          ...HEADERS.authorize(token.accessToken),
        },
        body: JSON.stringify({
          notes: examData.treatmentNotes || '',
          items: validItems.map((item, idx) => ({
            drugName: item.drugName.trim(),
            form: item.form?.trim() || '',
            concentration: item.concentration?.trim() || '',
            dose: item.dose?.trim() || 'حسب الإرشاد',
            frequency: item.frequency?.trim() || 'يومياً',
            duration: item.duration?.trim() || '',
            instructions: item.instructions?.trim() || '',
            sortOrder: idx,
          })),
        }),
      }).catch((e) => console.error('Prescription sync warning:', e));
    }

    await revalidateAppointmentsCache();
    return {
      status: true,
      code: 200,
      message: 'تم حفظ بيانات الكشف والروشتة بنجاح',
      payload: patchData.payload || null,
    };
  } catch (error) {
    console.error('saveAppointmentExaminationAction error:', error);
    return { status: false, code: 500, message: 'فشل حفظ بيانات الكشف' };
  }
}

/**
 * إنهاء الكشف واعتماد الروشتة وتسليم المريض للاستقبال
 */
export async function finishAndSubmitExamAction(
  appointmentId: string,
  visitId: string,
  version: number,
  examData: EntExaminationData
): Promise<ApiResponse<any>> {
  const token = await getNextAuthToken();
  if (!token?.accessToken) return RESPONSES.unauthorized;

  try {
    // 1. حفظ البيانات أولاً
    const targetVisitId = (visitId && visitId !== 'undefined' && visitId.trim() !== '') ? visitId : appointmentId;
    let effectiveVisitId = targetVisitId;
    try {
      const saveRes = await saveAppointmentExaminationAction(
        appointmentId,
        targetVisitId,
        version,
        examData
      );
      if (saveRes.status && (saveRes as any).payload?.id) {
        effectiveVisitId = (saveRes as any).payload.id;
      }
    } catch (saveErr) {
      console.warn('saveAppointmentExaminationAction error:', saveErr);
    }

    // 2. تحويل حالة الموعد إلى finish-exam مباشرةً (يقوم تلقائياً بإغلاق الزيارة المفتوحة وبث تحديث فوري للاستقبال)
    const finishRes = await fetch(
      `${process.env.API_URL}/appointments/${appointmentId}/finish-exam`,
      {
        method: 'POST',
        headers: {
          ...HEADERS.JsonBody,
          ...HEADERS.authorize(token.accessToken),
        },
      }
    );

    const finishData = await finishRes.json();
    await revalidateAppointmentsCache();
    return finishData;
  } catch (error) {
    console.error('finishAndSubmitExamAction error:', error);
    return { status: false, code: 500, message: 'فشل اعتماد وإنهاء الكشف' };
  }
}

/**
 * استرجاع تاريخ الروشتات السابقة للمريض من الزيارات السابقة
 */
export async function getPatientPrescriptionHistoryAction(
  patientId: string
): Promise<ApiResponse<any[]>> {
  const token = await getNextAuthToken();
  if (!token?.accessToken) return RESPONSES.unauthorized;

  try {
    const cleanId = String(patientId).trim();

    // 1. استرجاع الروشتات أولاً من booking-summary لأنها تحتوي على التفاصيل الغنية (اسم الطبيب وتاريخ الزيارة والتشخيص والأصناف)
    try {
      const summaryRes = await fetch(`${process.env.API_URL}/patients/${cleanId}/booking-summary`, {
        method: 'GET',
        headers: {
          ...HEADERS.JsonBody,
          ...HEADERS.authorize(token.accessToken),
        },
        cache: 'no-store',
      });

      if (summaryRes.ok) {
        const summaryData = await summaryRes.json();
        if (summaryData.status && Array.isArray(summaryData.payload?.prescriptions) && summaryData.payload.prescriptions.length > 0) {
          return {
            status: true,
            code: 200,
            payload: summaryData.payload.prescriptions,
          };
        }
      }
    } catch (e) {
      console.warn('Booking summary Rx lookup fallback:', e);
    }

    // 2. المحاولة البديلة عبر مسار الروشتات المباشر
    const res = await fetch(`${process.env.API_URL}/patients/${cleanId}/prescriptions?pageSize=100`, {
      method: 'GET',
      headers: {
        ...HEADERS.JsonBody,
        ...HEADERS.authorize(token.accessToken),
      },
      cache: 'no-store',
    });

    const data = await res.json();
    return data;
  } catch (error) {
    console.error('getPatientPrescriptionHistoryAction error:', error);
    return { status: false, code: 500, message: 'فشل جلب سجل الروشتات السابقة' };
  }
}
