import { HEADERS } from '@/shared/constant/api.constant';
import { getToken } from 'next-auth/jwt';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

/**
 * Direct binary streaming proxy to Express `/api/v1/attachments/upload-stream`
 * for ultrasound/sonar videos and snapshots up to 500MB without JSON base64 overhead.
 */
export async function POST(req: NextRequest) {
  const token = await getToken({
    req,
    cookieName: process.env.NEXT_AUTH_SESSION_COOKIE_NAME || 'dr-amr-clinic.session-token',
    secret: process.env.NEXTAUTH_SECRET,
  });

  if (!token?.accessToken) {
    return NextResponse.json(
      { message: 'Unauthorized', code: 401, status: false },
      { status: 401 }
    );
  }

  try {
    const apiUrl = process.env.API_URL || 'http://127.0.0.1:4010/api/v1';
    const fileName = req.headers.get('x-file-name') || 'sonar-capture.mp4';
    const fileCategory = req.headers.get('x-file-category') || 'sonar';
    const visitDate = req.headers.get('x-visit-date') || '';
    const patientName = req.headers.get('x-patient-name') || '';
    const contentType = req.headers.get('content-type') || 'application/octet-stream';

    if (!req.body) {
      return NextResponse.json(
        { status: false, code: 400, message: 'Empty upload stream' },
        { status: 400 }
      );
    }

    const upstreamRes = await fetch(`${apiUrl}/attachments/upload-stream`, {
      method: 'POST',
      headers: {
        ...HEADERS.authorize(token.accessToken),
        'content-type': contentType,
        'x-file-name': fileName,
        'x-file-category': fileCategory,
        ...(visitDate ? { 'x-visit-date': visitDate } : {}),
        ...(patientName ? { 'x-patient-name': patientName } : {}),
      },
      body: req.body,
      // @ts-expect-error Node.js undici streaming request requires duplex: 'half'
      duplex: 'half',
    });

    const data = await upstreamRes.json();
    if (upstreamRes.status === 401 || data.code === 401) {
      return NextResponse.json(data, { status: 401 });
    }

    return NextResponse.json(data, { status: upstreamRes.status });
  } catch (error: any) {
    return NextResponse.json(
      {
        message: error?.message || 'فشل رفع ملف السونار',
        status: false,
      },
      { status: 500 }
    );
  }
}
