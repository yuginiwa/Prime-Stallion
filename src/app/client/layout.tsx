import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getClientCareDataset } from '@/lib/client-care/dal';
import { ClientPortalShell } from './ClientPortalShell';

export default async function ClientPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/client' }),
    getClientCareDataset(),
  ]);

  const isStaff = session.profile.role === 'admin' || session.profile.role === 'encoder';
  const myGrants = dataset.memberships.filter(
    (m) => m.status === 'active' && (m.user_id === session.userId || m.email.toLowerCase() === session.profile.email.toLowerCase()),
  );
  const canViewBilling = isStaff || myGrants.some((g) => g.can_view_billing);

  return (
    <ClientPortalShell
      fullName={session.profile.full_name}
      role={session.profile.role}
      canViewBilling={canViewBilling}
    >
      {children}
    </ClientPortalShell>
  );
}
