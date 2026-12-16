import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getInventoryDataset } from '@/lib/inventory/dal';
import { TransfersClient } from './TransfersClient';

export const dynamic = 'force-dynamic';

export default async function InventoryTransfersPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/inventory/transfers' }),
    getInventoryDataset(),
  ]);

  return (
    <TransfersClient
      role={session.profile.role}
      dataset={dataset}
      todayIso={getManilaTodayIso()}
    />
  );
}
