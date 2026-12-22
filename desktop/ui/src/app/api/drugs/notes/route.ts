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
    const q = searchParams.get('q') || '';
    const limit = searchParams.get('limit') || '';

    const apiUrl = process.env.API_URL || 'http://localhost:4010/api/v1';
    const url = new URL(`${apiUrl}/drugs/notes`);
    if (q) url.searchParams.set('q', q);
    if (limit) url.searchParams.set('limit', limit);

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
      { message: error?.message || 'Failed to fetch clinic notes', status: false },
      { status: 500 }
    );
  }
}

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
    const apiUrl = process.env.API_URL || 'http://localhost:4010/api/v1';

    const res = await fetch(`${apiUrl}/drugs/notes`, {
      method: 'POST',
      headers: {
        ...HEADERS.JsonBody,
        ...HEADERS.authorize(token.accessToken),
      },
      body: JSON.stringify(body),
    });

    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message || 'Failed to save clinic note', status: false },
      { status: 500 }
    );
  }
}
