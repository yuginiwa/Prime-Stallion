import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getInventoryDataset } from '@/lib/inventory/dal';
import { SettingsClient } from './SettingsClient';

export const dynamic = 'force-dynamic';

export default async function InventorySettingsPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/inventory/settings' }),
    getInventoryDataset(),
  ]);

  return <SettingsClient role={session.profile.role} dataset={dataset} />;
}
