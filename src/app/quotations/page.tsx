import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getQuotationsDashboardDataset } from '@/lib/quotations/dal';
import { QuotationsDashboardClient } from './QuotationsDashboardClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Dashboard' };

export default async function QuotationsDashboardPage() {
  const [session, data] = await Promise.all([
    requireCashflowSession({ nextPath: '/quotations' }),
    getQuotationsDashboardDataset('/quotations'),
  ]);

  return (
    <QuotationsDashboardClient
      role={session.profile.role}
      currentUserId={session.userId}
      quotations={data.quotations}
      todayIso={data.todayIso}
      schemaReady={data.schemaReady}
    />
  );
}
