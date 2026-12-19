import { NextResponse } from 'next/server';

export function mapApiError(err: unknown, fallback = 'Operation failed.') {
  const msg = (err as Error)?.message || fallback;
  if (msg.startsWith('CONFLICT:')) {
    return NextResponse.json({ error: msg.slice(9) }, { status: 409 });
  }
  if (msg.startsWith('BAD_REQUEST:')) {
    return NextResponse.json({ error: msg.slice(12) }, { status: 400 });
  }
  if (msg.startsWith('FORBIDDEN:')) {
    return NextResponse.json({ error: msg.slice(10) }, { status: 403 });
  }
  if (msg.startsWith('NOT_FOUND:')) {
    return NextResponse.json({ error: msg.slice(10) }, { status: 404 });
  }
  if (msg.startsWith('SERVICE_UNAVAILABLE:')) {
    return NextResponse.json({ error: msg.slice(20) }, { status: 503 });
  }
  if (msg.includes('Production persistence requires')) {
    return NextResponse.json({ error: msg }, { status: 503 });
  }
  return NextResponse.json({ error: fallback }, { status: 500 });
}
