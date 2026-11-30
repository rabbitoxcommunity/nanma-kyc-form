import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

const PUBLIC_ADMIN = ['/admin/login', '/api/admin/login'];

async function isAdmin(req: NextRequest) {
  const t = req.cookies.get('nk_admin')?.value;
  if (!t || !process.env.SESSION_SECRET) return false;
  try {
    const { payload } = await jwtVerify(t, new TextEncoder().encode(process.env.SESSION_SECRET));
    return payload.k === 'admin';
  } catch { return false; }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Block cross-site writes: any non-GET API call must come from this site.
  if (pathname.startsWith('/api/') && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const origin = req.headers.get('origin');
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
    if (!origin || new URL(origin).host !== host) {
      return NextResponse.json({ error: 'Cross-site request blocked' }, { status: 403 });
    }
  }

  const adminArea = pathname === '/admin' || pathname.startsWith('/admin/') || pathname.startsWith('/api/admin/');
  if (adminArea && !PUBLIC_ADMIN.includes(pathname) && !(await isAdmin(req))) {
    if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
    // Build the address from the request's own host. Behind nginx, req.nextUrl carries
    // the internal address (localhost:3000), which the browser can't open.
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || req.nextUrl.host;
    const proto = (req.headers.get('x-forwarded-proto') || req.nextUrl.protocol.replace(':', '')).split(',')[0].trim();
    return NextResponse.redirect(new URL('/admin/login', `${proto}://${host}`));
  }
  const res = NextResponse.next();
  if (pathname.startsWith('/i/') || adminArea) {
    res.headers.set('Cache-Control', 'no-store');
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return res;
}

export const config = { matcher: ['/admin', '/admin/:path*', '/api/:path*', '/i/:path*'] };
