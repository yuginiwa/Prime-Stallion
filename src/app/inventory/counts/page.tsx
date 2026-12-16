import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getInventoryDataset } from '@/lib/inventory/dal';
import { CountsClient } from './CountsClient';

export const dynamic = 'force-dynamic';

export default async function InventoryCountsPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/inventory/counts' }),
    getInventoryDataset(),
  ]);

  return <CountsClient role={session.profile.role} dataset={dataset} />;
}
