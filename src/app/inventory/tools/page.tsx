import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getInventoryDataset } from '@/lib/inventory/dal';
import { ToolsClient } from './ToolsClient';

export const dynamic = 'force-dynamic';

export default async function InventoryToolsPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/inventory/tools' }),
    getInventoryDataset(),
  ]);

  return (
    <ToolsClient
      role={session.profile.role}
      dataset={dataset}
      todayIso={getManilaTodayIso()}
    />
  );
}
