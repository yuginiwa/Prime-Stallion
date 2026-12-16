import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { sanitizeNextPath } from '@/domain/cashflow';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { LoginForm } from './LoginForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Restricted internal authentication for Prime Stallion Cash Flow Monitoring.',
  robots: { index: false, follow: false, nocache: true },
};

type SearchParams = Promise<{ next?: string; mfa?: string }>;

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next);
  const supabaseReady = isSupabaseConfigured();

  let initialMfaFactorId: string | undefined;

  if (supabaseReady) {
    const session = await getCashflowSession();
    if (session && !session.mfaRequired) {
      redirect(nextPath);
    }
    if (session && session.mfaRequired) {
      const supabase = await createSupabaseServerClient();
      const { data: factors } = (await supabase?.auth.mfa.listFactors()) ?? { data: null };
      initialMfaFactorId = factors?.totp?.find((f) => f.status === 'verified')?.id;
    }
  }

  return (
    <LoginForm
      nextPath={nextPath}
      supabaseReady={supabaseReady}
      initialMfaFactorId={initialMfaFactorId}
    />
  );
}
