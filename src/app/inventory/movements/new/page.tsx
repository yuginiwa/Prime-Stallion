import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getInventoryDataset } from '@/lib/inventory/dal';
import { MovementsClient } from './MovementsClient';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ tab?: string }> };

export default async function InventoryMovementsPage({ searchParams }: Props) {
  const [session, dataset, sp] = await Promise.all([
    requireCashflowSession({ nextPath: '/inventory/movements/new' }),
    getInventoryDataset(),
    searchParams,
  ]);

  return (
    <MovementsClient
      role={session.profile.role}
      dataset={dataset}
      todayIso={getManilaTodayIso()}
      initialTab={sp.tab ?? 'issue-return'}
    />
  );
}
