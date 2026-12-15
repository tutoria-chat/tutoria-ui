import { NextRequest, NextResponse } from 'next/server';

/**
 * Second sign-in step for accounts with MFA. Same shape as /api/auth/login: the browser
 * sends the short-lived mfaToken and the code; this route adds the client credentials
 * server-side and forwards to the Auth API.
 */
export async function POST(request: NextRequest) {
  try {
    const { mfaToken, code } = await request.json();
    if (!mfaToken || !code) {
      return NextResponse.json({ detail: 'mfaToken and code are required' }, { status: 400 });
    }
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
    const clientId = process.env.TUTORIA_CLIENT_ID;
    const clientSecret = process.env.TUTORIA_CLIENT_SECRET;
    if (!apiBaseUrl || !clientId || !clientSecret) {
      return NextResponse.json({ detail: 'Server configuration error' }, { status: 500 });
    }
    const response = await fetch(`${apiBaseUrl}/api/auth/mfa/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mfaToken, code: String(code).replace(/\s+/g, ''), clientId, clientSecret }),
    });
    const data = await response.json().catch(() => ({}));
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error('[Next.js API Route] MFA verify error:', error instanceof Error ? error.message : error);
    return NextResponse.json({ detail: 'Internal server error during sign-in' }, { status: 500 });
  }
}
