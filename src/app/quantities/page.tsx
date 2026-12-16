import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getQuantitiesDashboardDataset } from '@/lib/quantities/dal';
import { QuantitiesDashboardClient } from './QuantitiesDashboardClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Dashboard' };

type Props = { searchParams: Promise<{ project?: string }> };

export default async function QuantitiesDashboardPage({ searchParams }: Props) {
  const sp = await searchParams;
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/quantities' }),
    getQuantitiesDashboardDataset('/quantities'),
  ]);

  return (
    <QuantitiesDashboardClient
      role={session.profile.role}
      dataset={dataset}
      initialProjectFilter={sp.project ?? ''}
    />
  );
}
