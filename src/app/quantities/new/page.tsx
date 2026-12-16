import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getQuantitiesDashboardDataset } from '@/lib/quantities/dal';
import { NewTakeoffClient } from './NewTakeoffClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New Takeoff' };

export default async function NewTakeoffPage() {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/quantities/new' });
  const dataset = await getQuantitiesDashboardDataset('/quantities/new');
  return <NewTakeoffClient dataset={dataset} />;
}
