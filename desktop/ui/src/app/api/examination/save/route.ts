import { HEADERS } from '@/shared/constant/api.constant';
import { getToken } from 'next-auth/jwt';
import { NextRequest, NextResponse } from 'next/server';

/**
 * مسار خفيف وسريع للحفظ التلقائي لاستمارة الكشف بدون إعادة تحميل شجرة Server Components
 */
export async function POST(req: NextRequest) {
  const token = await getToken({ req, cookieName: process.env.NEXT_AUTH_SESSION_COOKIE_NAME || 'dr-amr-clinic.session-token', secret: process.env.NEXTAUTH_SECRET });

  if (!token?.accessToken) {
    return NextResponse.json(
      { message: 'Unauthorized', code: 401, status: false },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const { appointmentId, visitId, version, examData } = body || {};
    const targetVisitId =
      visitId && visitId !== 'undefined' && String(visitId).trim() !== ''
        ? String(visitId)
        : String(appointmentId || '');

    if (!targetVisitId || !examData) {
      return NextResponse.json(
        { status: false, code: 400, message: 'معرف الزيارة أو بيانات الكشف غير مكتملة' },
        { status: 400 }
      );
    }

    const apiUrl = process.env.API_URL || 'http://127.0.0.1:4010/api/v1';
    const authHeaders = {
      ...HEADERS.JsonBody,
      ...HEADERS.authorize(token.accessToken),
    };

    const patchRes = await fetch(`${apiUrl}/visits/${encodeURIComponent(targetVisitId)}`, {
      method: 'PATCH',
      headers: authHeaders,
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
    if (!patchData?.status) {
      return NextResponse.json(patchData, { status: patchRes.status || 400 });
    }

    const resolvedVisitId =
      patchData.payload?.id || patchData.payload?._id || targetVisitId;

    const validItems = Array.isArray(examData.prescriptionItems)
      ? examData.prescriptionItems.filter(
          (item: any) => item && item.drugName && String(item.drugName).trim().length > 0
        )
      : [];

    if (validItems.length > 0 && resolvedVisitId) {
      await fetch(`${apiUrl}/visits/${encodeURIComponent(resolvedVisitId)}/prescriptions`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          notes: examData.treatmentNotes || '',
          items: validItems.map((item: any, idx: number) => ({
            drugName: String(item.drugName).trim(),
            form: item.form?.trim() || '',
            concentration: item.concentration?.trim() || '',
            dose: item.dose?.trim() || 'حسب الإرشاد',
            frequency: item.frequency?.trim() || 'يومياً',
            duration: item.duration?.trim() || '',
            instructions: item.instructions?.trim() || '',
            sortOrder: idx,
          })),
        }),
      }).catch(() => {});
    }

    return NextResponse.json({
      status: true,
      code: 200,
      payload: patchData.payload || null,
    });
  } catch (error: any) {
    return NextResponse.json(
      { status: false, code: 500, message: error?.message || 'فشل الحفظ التلقائي' },
      { status: 500 }
    );
  }
}
