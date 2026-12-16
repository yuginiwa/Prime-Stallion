import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import type { UserProfile, UserRole } from '@/domain/cashflow';
import { sanitizeNextPath } from '@/domain/cashflow';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type CashflowSession = {
  userId: string;
  email: string;
  profile: UserProfile;
  mfaRequired: boolean;
  mfaEnrolled: boolean;
};

/**
 * Request-memoized server verification of the current user session, active profile,
 * RBAC role, and MFA Authenticator Assurance Level (AAL).
 * Always uses supabase.auth.getUser() to validate the JWT directly with Supabase Auth.
 */
export const getCashflowSession = cache(async (): Promise<CashflowSession | null> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) return null;

  let profile: UserProfile | null = null;
  const v2Res = await supabase
    .from('user_profiles')
    .select(
      'id, full_name, email, role, is_active, can_view_sensitive_docs, can_export_doc_packs, created_at',
    )
    .eq('id', user.id)
    .maybeSingle<UserProfile>();

  if (!v2Res.error && v2Res.data) {
    profile = v2Res.data;
  } else {
    const v1Res = await supabase
      .from('user_profiles')
      .select('id, full_name, email, role, is_active, created_at')
      .eq('id', user.id)
      .maybeSingle<UserProfile>();
    if (!v1Res.error && v1Res.data) {
      profile = v1Res.data;
    }
  }

  if (!profile || !profile.is_active) {
    return null;
  }

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const mfaEnrolled = aal?.nextLevel === 'aal2' || aal?.currentLevel === 'aal2';
  const mfaRequired = aal?.nextLevel === 'aal2' && aal?.currentLevel !== 'aal2';

  return {
    userId: user.id,
    email: user.email ?? profile.email,
    profile,
    mfaRequired,
    mfaEnrolled,
  };
});

/**
 * Enforces authentication, MFA completion, active membership, and optional role restriction.
 * Use in every /cashflow Server Component and Server Action.
 */
export async function requireCashflowSession(options?: {
  roles?: UserRole[];
  nextPath?: string;
}): Promise<CashflowSession> {
  const session = await getCashflowSession();
  const next = sanitizeNextPath(options?.nextPath);

  if (!session) {
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  if (session.mfaRequired) {
    redirect(`/login?mfa=1&next=${encodeURIComponent(next)}`);
  }

  if (options?.roles && !options.roles.includes(session.profile.role)) {
    redirect('/cashflow');
  }

  return session;
}

export function canEncode(role: UserRole): boolean {
  return role === 'admin' || role === 'encoder';
}

export function isAdmin(role: UserRole): boolean {
  return role === 'admin';
}
