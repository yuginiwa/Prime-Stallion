'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { loginSchema, mfaVerifySchema, sanitizeNextPath } from '@/domain/cashflow';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordFailedLogin,
} from '@/lib/cashflow/rate-limit';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type LoginActionState = {
  error?: string;
  step?: 'password' | 'mfa';
  factorId?: string;
  next?: string;
};

async function getClientRateKey(email: string): Promise<string> {
  const hdrs = await headers();
  const forwarded = hdrs.get('x-forwarded-for')?.split(',')[0]?.trim();
  const ip = forwarded || hdrs.get('x-real-ip') || 'local';
  return `${ip}::${email.toLowerCase()}`;
}

export async function loginAction(
  _prevState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const rawEmail = String(formData.get('email') ?? '');
  const rawPassword = String(formData.get('password') ?? '');
  const next = sanitizeNextPath(String(formData.get('next') ?? '/cashflow'));

  const parsed = loginSchema.safeParse({
    email: rawEmail,
    password: rawPassword,
    next,
  });

  if (!parsed.success) {
    return {
      step: 'password',
      next,
      error: 'Enter a valid email address and password.',
    };
  }

  const rateKey = await getClientRateKey(parsed.data.email);
  const limit = checkLoginRateLimit(rateKey);
  if (!limit.allowed) {
    const mins = Math.max(1, Math.ceil(limit.retryAfterSec / 60));
    return {
      step: 'password',
      next,
      error: `Too many failed sign-in attempts. Please wait ${mins} minute${mins === 1 ? '' : 's'} and try again.`,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      step: 'password',
      next,
      error: 'Authentication backend is not configured yet. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.',
    };
  }

  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (authError || !authData.user) {
    recordFailedLogin(rateKey);
    return {
      step: 'password',
      next,
      error: 'Invalid email or password.',
    };
  }

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('id, is_active')
    .eq('id', authData.user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    recordFailedLogin(rateKey);
    return {
      step: 'password',
      next,
      error: 'Invalid email or password.',
    };
  }

  clearLoginFailures(rateKey);

  // Check if TOTP MFA challenge is required (AAL2)
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === 'aal2' && aal?.currentLevel !== 'aal2') {
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const verifiedTotp = factors?.totp?.find((f) => f.status === 'verified');
    if (verifiedTotp) {
      return {
        step: 'mfa',
        factorId: verifiedTotp.id,
        next,
      };
    }
  }

  redirect(next);
}

export async function verifyMfaAction(
  prevState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const factorId = String(formData.get('factorId') ?? prevState.factorId ?? '');
  const code = String(formData.get('code') ?? '');
  const next = sanitizeNextPath(String(formData.get('next') ?? prevState.next ?? '/cashflow'));

  const parsed = mfaVerifySchema.safeParse({ factorId, code });
  if (!parsed.success) {
    return {
      step: 'mfa',
      factorId,
      next,
      error: parsed.error.issues[0]?.message ?? 'Enter the 6-digit authenticator code.',
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      step: 'mfa',
      factorId,
      next,
      error: 'Authentication service unavailable.',
    };
  }

  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: parsed.data.factorId,
    code: parsed.data.code,
  });

  if (error) {
    return {
      step: 'mfa',
      factorId,
      next,
      error: 'Invalid or expired 6-digit code. Try the current code from your authenticator app.',
    };
  }

  redirect(next);
}

export async function logoutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  redirect('/login');
}
