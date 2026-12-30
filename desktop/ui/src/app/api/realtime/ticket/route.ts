import { getToken } from 'next-auth/jwt';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const token = await getToken({ req, cookieName: process.env.NEXT_AUTH_SESSION_COOKIE_NAME || 'dr-amr-clinic.session-token', secret: process.env.NEXTAUTH_SECRET });
  if (!token?.accessToken) {
    return NextResponse.json({ status: false, message: 'Unauthorized' }, { status: 401 });
  }

  try {
    const apiUrl = process.env.API_URL || 'http://127.0.0.1:4010/api/v1';
    const res = await fetch(`${apiUrl}/auth/socket-ticket`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token.accessToken}`,
      },
      cache: 'no-store',
    });
    const data = await res.json();
    const socketUrl = apiUrl.replace(/\/api\/v1\/?$/, '');
    return NextResponse.json({ ...data, socketUrl }, { status: res.status });
  } catch (err: any) {
    return NextResponse.json({ status: false, message: 'Failed to fetch socket ticket' }, { status: 500 });
  }
}

