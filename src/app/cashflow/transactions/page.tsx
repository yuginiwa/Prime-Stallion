import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getCashflowDataset } from '@/lib/cashflow/dal';
import { TransactionsClient } from './TransactionsClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Transactions' };

type SearchParams = Promise<{ new?: string; project?: string; status?: string }>;

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const [session, data, params] = await Promise.all([
    requireCashflowSession({ nextPath: '/cashflow/transactions' }),
    getCashflowDataset('/cashflow/transactions'),
    searchParams,
  ]);

  return (
    <TransactionsClient
      role={session.profile.role}
      accounts={data.accounts}
      projects={data.projects}
      categories={data.categories}
      transactions={data.transactions}
      todayIso={data.todayIso}
      initialNewOpen={params.new === '1'}
      initialProjectId={params.project ?? ''}
      initialStatus={params.status ?? ''}
    />
  );
}
