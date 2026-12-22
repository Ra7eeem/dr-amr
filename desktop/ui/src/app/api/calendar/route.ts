import { HEADERS } from '@/shared/constant/api.constant';
import { getToken } from 'next-auth/jwt';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const token = await getToken({ req, cookieName: process.env.NEXT_AUTH_SESSION_COOKIE_NAME || 'dr-amr-clinic.session-token', secret: process.env.NEXTAUTH_SECRET });

  if (!token?.accessToken) {
    return NextResponse.json(
      { message: 'Unauthorized', code: 401, status: false },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date') || '';
    const doctorId = searchParams.get('doctorId') || '';
    const view = searchParams.get('view') || 'day';

    const apiUrl = process.env.API_URL || 'http://localhost:4010/api/v1';
    const url = new URL(`${apiUrl}/appointments/calendar`);
    if (date) url.searchParams.set('date', date);
    if (doctorId) url.searchParams.set('doctorId', doctorId);
    if (view) url.searchParams.set('view', view);

    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        ...HEADERS.JsonBody,
        ...HEADERS.authorize(token.accessToken),
      },
      cache: 'no-store',
    });

    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message || 'Failed to fetch calendar', status: false },
      { status: 500 }
    );
  }
}
