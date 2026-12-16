import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getClientCareDataset } from '@/lib/client-care/dal';
import { NewServiceClient } from './NewServiceClient';

export const dynamic = 'force-dynamic';

export default async function ClientNewServicePage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/client/service/new' }),
    getClientCareDataset(),
  ]);

  const myGrants = dataset.memberships.filter(
    (m) =>
      m.status === 'active' &&
      (m.user_id === session.userId ||
        m.email.toLowerCase() === session.profile.email.toLowerCase()),
  );

  return (
    <NewServiceClient
      fullName={session.profile.full_name}
      grants={myGrants}
      projects={dataset.projects}
    />
  );
}
