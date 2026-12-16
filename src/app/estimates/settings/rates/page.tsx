import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getRatesDataset } from '@/lib/estimates/dal';
import { RatesManagerClient } from './RatesManagerClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Rate Library' };

export default async function EstimatorRatesPage() {
  const [session, data] = await Promise.all([
    requireCashflowSession({ nextPath: '/estimates/settings/rates' }),
    getRatesDataset('/estimates/settings/rates'),
  ]);

  return (
    <RatesManagerClient
      role={session.profile.role}
      rates={data.rates}
      todayIso={data.todayIso}
      schemaReady={data.schemaReady}
    />
  );
}
