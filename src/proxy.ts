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
  const isCashflowPage = pathname === '/cashflow' || pathname.startsWith('/cashflow/');
  const isCashflowApi = pathname.startsWith('/api/cashflow');
  const isLoginPage = pathname === '/login';

  const config = getSupabaseConfig();

  // Fail closed when Supabase is not configured yet: never allow access to /cashflow or /api/cashflow
  if (!config) {
    if (isCashflowApi) {
      return applyPrivateSecurityHeaders(
        NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
      );
    }
    if (isCashflowPage) {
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

  if (!user && isCashflowApi) {
    return applyPrivateSecurityHeaders(
      NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    );
  }

  if (!user && isCashflowPage) {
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
  matcher: ['/login', '/cashflow/:path*', '/api/cashflow/:path*'],
};
