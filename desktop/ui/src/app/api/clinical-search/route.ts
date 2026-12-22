import { getToken } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  const fromDate = req.nextUrl.searchParams.get("fromDate")?.trim() ?? "";
  const toDate = req.nextUrl.searchParams.get("toDate")?.trim() ?? "";

  if (query.length < 1 && !fromDate && !toDate) {
    return NextResponse.json({ status: true, payload: [] });
  }

  const token = await getToken({ req, cookieName: process.env.NEXT_AUTH_SESSION_COOKIE_NAME || 'dr-amr-clinic.session-token', secret: process.env.NEXTAUTH_SECRET });

  if (!token?.accessToken) {
    return NextResponse.json(
      { message: "Unauthorized", code: 401, status: false },
      { status: 401 },
    );
  }

  try {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (fromDate) params.set("fromDate", fromDate);
    if (toDate) params.set("toDate", toDate);

    const res = await fetch(
      `${process.env.API_URL}/visits/clinical/search?${params.toString()}`,
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token.accessToken}`,
        },
        cache: "no-store",
      },
    );

    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    console.error("Error in clinical-search API route:", err);
    return NextResponse.json(
      { message: "Failed to search clinical records", status: false, payload: [] },
      { status: 500 },
    );
  }
}

