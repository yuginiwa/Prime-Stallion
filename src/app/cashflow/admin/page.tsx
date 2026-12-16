import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getAdminData } from '@/lib/cashflow/dal';
import { AdminClient } from './AdminClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin & Audit' };

export default async function CashflowAdminPage() {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/cashflow/admin',
  });
  const { profiles, auditLogs } = await getAdminData();

  return (
    <AdminClient
      currentUserId={session.userId}
      profiles={profiles}
      auditLogs={auditLogs}
    />
  );
}
