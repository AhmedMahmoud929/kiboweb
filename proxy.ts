import { NextResponse, type NextRequest } from 'next/server';
import { accounts } from '@/lib/accounts';
import { isAllowed, isOpenToAll } from '@/lib/guard';
import { publicAddress } from '@/lib/hosted';
import { sessionCookie } from '@/lib/session';

/** A name and a password. Nobody who isn't signed in may send more. */
const LOGIN_BYTES = 4096;

export function proxy(request: NextRequest) {
  const address = publicAddress();
  if (!isAllowed(request.headers.get('host'), request.headers.get('origin'), address)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (!address) return NextResponse.next();

  const { pathname } = request.nextUrl;
  // app() looks at the account again: this keeps out what never asks for it, and sends pages to the sign-in.
  if (isOpenToAll(pathname)) {
    const size = request.headers.get('content-length');
    if (request.method !== 'GET' && request.method !== 'HEAD' && !(size !== null && Number(size) <= LOGIN_BYTES)) return NextResponse.json({ error: 'bad_request', message: 'This is too long.' }, { status: 413 });
  } else if (!accounts().who(request.cookies.get(sessionCookie(address))?.value)) {
    if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'signed_out', message: 'Sign in again.' }, { status: 401 });
    return NextResponse.redirect(new URL('/login', address));
  }
  const response = NextResponse.next();
  response.headers.set('x-frame-options', 'DENY');
  return response;
}

/** All but the routes that take large files. They check the same things themselves: lib/upload.ts. */
export const config = { matcher: ['/((?!api/backup$|api/studio/[^/]+/sound$|api/cards/[^/]+/photo$).*)'] };
