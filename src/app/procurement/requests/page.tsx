import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getProcurementDataset } from '@/lib/procurement/dal';
import { RequestsViewClient } from './RequestsViewClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Material Requests' };

export default async function ProcurementRequestsPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/procurement/requests' }),
    getProcurementDataset('/procurement/requests'),
  ]);

  return <RequestsViewClient role={session.profile.role} dataset={dataset} />;
}
