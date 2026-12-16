import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getProcurementDataset } from '@/lib/procurement/dal';
import { SuppliersClient } from './SuppliersClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Suppliers' };

export default async function ProcurementSuppliersPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/procurement/suppliers' }),
    getProcurementDataset('/procurement/suppliers'),
  ]);

  return <SuppliersClient role={session.profile.role} dataset={dataset} />;
}
