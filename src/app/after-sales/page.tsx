import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getClientCareDataset } from '@/lib/client-care/dal';
import { AfterSalesQueueClient } from './AfterSalesQueueClient';

export const dynamic = 'force-dynamic';

export default async function AfterSalesPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  const [session, dataset, sp] = await Promise.all([
    requireCashflowSession({ nextPath: '/after-sales' }),
    getClientCareDataset(),
    searchParams,
  ]);

  return (
    <AfterSalesQueueClient
      role={session.profile.role}
      dataset={dataset}
      todayIso={getManilaTodayIso()}
      initialProject={sp.project ?? ''}
    />
  );
}
