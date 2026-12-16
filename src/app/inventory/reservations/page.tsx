import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getInventoryDataset } from '@/lib/inventory/dal';
import { ReservationsClient } from './ReservationsClient';

export const dynamic = 'force-dynamic';

export default async function InventoryReservationsPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/inventory/reservations' }),
    getInventoryDataset(),
  ]);

  return <ReservationsClient role={session.profile.role} dataset={dataset} />;
}
