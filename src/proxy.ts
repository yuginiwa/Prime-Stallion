import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { sanitizeNextPath } from '@/domain/cashflow';
import { getSupabaseConfig } from '@/lib/supabase/config';

function applyPrivateSecurityHeaders(response: NextResponse) {
  response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const isPrivatePage =
    pathname === '/portal' ||
    pathname.startsWith('/portal/') ||
    pathname === '/calendar' ||
    pathname.startsWith('/calendar/') ||
    pathname === '/cashflow' ||
    pathname.startsWith('/cashflow/') ||
    pathname === '/estimates' ||
    pathname.startsWith('/estimates/') ||
    pathname === '/quotations' ||
    pathname.startsWith('/quotations/') ||
    pathname === '/pm' ||
    pathname.startsWith('/pm/') ||
    pathname === '/quantities' ||
    pathname.startsWith('/quantities/') ||
    pathname === '/procurement' ||
    pathname.startsWith('/procurement/') ||
    pathname === '/inventory' ||
    pathname.startsWith('/inventory/') ||
    pathname === '/attendance' ||
    pathname.startsWith('/attendance/') ||
    pathname === '/payroll' ||
    pathname.startsWith('/payroll/') ||
    pathname === '/me' ||
    pathname.startsWith('/me/') ||
    pathname === '/daily-reports' ||
    pathname.startsWith('/daily-reports/') ||
    pathname === '/after-sales' ||
    pathname.startsWith('/after-sales/') ||
    pathname === '/service' ||
    pathname.startsWith('/service/') ||
    pathname === '/client' ||
    pathname.startsWith('/client/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/');
  const isPrivateApi =
    pathname.startsWith('/api/cashflow') ||
    pathname.startsWith('/api/calendar') ||
    pathname.startsWith('/api/estimates') ||
    pathname.startsWith('/api/quotations') ||
    pathname.startsWith('/api/pm') ||
    pathname.startsWith('/api/quantities') ||
    pathname.startsWith('/api/procurement') ||
    pathname.startsWith('/api/inventory') ||
    pathname.startsWith('/api/payroll') ||
    pathname.startsWith('/api/daily-reports') ||
    pathname.startsWith('/api/client-care');
  const isLoginPage = pathname === '/login';

  const config = getSupabaseConfig();

  // Fail closed when Supabase is not configured yet: never allow access to internal tools or APIs
  if (!config) {
    if (isPrivateApi) {
      return applyPrivateSecurityHeaders(
        NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
      );
    }
    if (isPrivatePage) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('next', sanitizeNextPath(pathname));
      return applyPrivateSecurityHeaders(NextResponse.redirect(loginUrl));
    }
    return applyPrivateSecurityHeaders(NextResponse.next());
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, {
            ...options,
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
          });
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && isPrivateApi) {
    return applyPrivateSecurityHeaders(
      NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    );
  }

  if (!user && isPrivatePage) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', sanitizeNextPath(pathname));
    return applyPrivateSecurityHeaders(NextResponse.redirect(loginUrl));
  }

  if (user && isLoginPage && searchParams.get('mfa') !== '1') {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const needsMfa = aal?.nextLevel === 'aal2' && aal?.currentLevel !== 'aal2';
    if (!needsMfa) {
      const target = sanitizeNextPath(searchParams.get('next'));
      return applyPrivateSecurityHeaders(NextResponse.redirect(new URL(target, request.url)));
    }
  }

  return applyPrivateSecurityHeaders(response);
}

export const config = {
  matcher: [
    '/login',
    '/portal/:path*',
    '/calendar/:path*',
    '/api/calendar/:path*',
    '/cashflow/:path*',
    '/api/cashflow/:path*',
    '/estimates/:path*',
    '/api/estimates/:path*',
    '/quotations/:path*',
    '/api/quotations/:path*',
    '/pm/:path*',
    '/api/pm/:path*',
    '/quantities/:path*',
    '/api/quantities/:path*',
    '/procurement/:path*',
    '/api/procurement/:path*',
    '/inventory/:path*',
    '/api/inventory/:path*',
    '/attendance/:path*',
    '/payroll/:path*',
    '/me/:path*',
    '/api/payroll/:path*',
    '/daily-reports/:path*',
    '/api/daily-reports/:path*',
    '/after-sales/:path*',
    '/service/:path*',
    '/client/:path*',
    '/admin/:path*',
    '/api/client-care/:path*',
  ],
};
