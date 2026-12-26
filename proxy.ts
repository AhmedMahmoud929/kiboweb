import { NextResponse, type NextRequest } from 'next/server';
import { isAllowed } from '@/lib/guard';

export function proxy(request: NextRequest) {
  if (isAllowed(request.headers.get('host'), request.headers.get('origin'))) return NextResponse.next();
  return NextResponse.json({ error: 'forbidden' }, { status: 403 });
}
