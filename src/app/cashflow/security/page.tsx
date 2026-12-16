import { requireCashflowSession } from '@/lib/cashflow/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { SecurityClient } from './SecurityClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Security & 2FA' };

export default async function SecurityPage() {
  const session = await requireCashflowSession({ nextPath: '/cashflow/security' });
  const supabase = await createSupabaseServerClient();
  const { data: factorsData } = (await supabase?.auth.mfa.listFactors()) ?? { data: null };

  const verifiedFactors = (factorsData?.totp ?? [])
    .filter((f) => f.status === 'verified')
    .map((f) => ({
      id: f.id,
      friendlyName: f.friendly_name || 'Authenticator App',
      status: f.status,
      createdAt: f.created_at,
    }));

  return <SecurityClient email={session.email} initialFactors={verifiedFactors} />;
}
