import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getCashflowDataset } from '@/lib/cashflow/dal';
import { ReportsClient } from './ReportsClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Reports' };

export default async function ReportsPage() {
  const [session, data] = await Promise.all([
    requireCashflowSession({ nextPath: '/cashflow/reports' }),
    getCashflowDataset('/cashflow/reports'),
  ]);

  return (
    <ReportsClient
      accounts={data.accounts}
      projects={data.projects}
      categories={data.categories}
      transactions={data.transactions}
      todayIso={data.todayIso}
      preparedBy={session.profile.full_name}
    />
  );
}
