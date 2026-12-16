import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getInventoryDataset } from '@/lib/inventory/dal';
import { InventoryDashboardClient } from './InventoryDashboardClient';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ project?: string; location?: string }> };

export default async function InventoryHomePage({ searchParams }: Props) {
  const [session, dataset, sp] = await Promise.all([
    requireCashflowSession({ nextPath: '/inventory' }),
    getInventoryDataset(),
    searchParams,
  ]);

  let initialLocationId = sp.location ?? '';
  if (!initialLocationId && sp.project) {
    const byProject = dataset.locations.find(
      (l) => l.cf_project_id === sp.project || l.project_code === sp.project,
    );
    if (byProject) initialLocationId = byProject.id;
  }

  return (
    <InventoryDashboardClient
      role={session.profile.role}
      dataset={dataset}
      todayIso={getManilaTodayIso()}
      initialLocationId={initialLocationId}
    />
  );
}
