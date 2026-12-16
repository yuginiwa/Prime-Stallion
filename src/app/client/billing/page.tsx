import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getClientCareDataset } from '@/lib/client-care/dal';
import { ClientBillingClient } from './ClientBillingClient';

export const dynamic = 'force-dynamic';

export default async function ClientBillingPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/client/billing' }),
    getClientCareDataset(),
  ]);

  const isStaff = session.profile.role === 'admin' || session.profile.role === 'encoder';
  const myGrants = dataset.memberships.filter(
    (m) =>
      m.status === 'active' &&
      (m.user_id === session.userId ||
        m.email.toLowerCase() === session.profile.email.toLowerCase()),
  );
  const canViewBilling = isStaff || myGrants.some((g) => g.can_view_billing);

  return (
    <ClientBillingClient
      canViewBilling={canViewBilling}
      proofs={canViewBilling ? dataset.paymentProofs : []}
      todayIso={getManilaTodayIso()}
    />
  );
}
