import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getClientCareDataset } from '@/lib/client-care/dal';
import { RegisterClient } from './RegisterClient';

export const dynamic = 'force-dynamic';

export default async function WarrantyRegisterPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/after-sales/register' }),
    getClientCareDataset(),
  ]);

  return <RegisterClient role={session.profile.role} dataset={dataset} />;
}
