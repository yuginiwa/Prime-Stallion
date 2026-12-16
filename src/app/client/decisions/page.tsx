import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getClientCareDataset } from '@/lib/client-care/dal';
import { ClientDecisionsClient } from './ClientDecisionsClient';

export const dynamic = 'force-dynamic';

export default async function ClientDecisionsPage() {
  const [, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/client/decisions' }),
    getClientCareDataset(),
  ]);

  return <ClientDecisionsClient dataset={dataset} />;
}
