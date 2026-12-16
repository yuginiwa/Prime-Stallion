import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getEstimatesDashboardDataset } from '@/lib/estimates/dal';
import { EstimatesDashboardClient } from './EstimatesDashboardClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Dashboard' };

export default async function EstimatesDashboardPage() {
  const [session, data] = await Promise.all([
    requireCashflowSession({ nextPath: '/estimates' }),
    getEstimatesDashboardDataset('/estimates'),
  ]);

  return (
    <EstimatesDashboardClient
      role={session.profile.role}
      currentUserId={session.userId}
      estimates={data.estimates}
      rates={data.rates}
      todayIso={data.todayIso}
      schemaReady={data.schemaReady}
    />
  );
}
