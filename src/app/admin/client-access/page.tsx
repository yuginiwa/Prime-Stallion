import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getClientCareDataset } from '@/lib/client-care/dal';
import { ClientAccessAdminClient } from './ClientAccessAdminClient';

export const dynamic = 'force-dynamic';

export default async function ClientAccessAdminPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/admin/client-access' }),
    getClientCareDataset(),
  ]);

  return (
    <ClientAccessAdminClient
      role={session.profile.role}
      dataset={dataset}
      todayIso={getManilaTodayIso()}
    />
  );
}
