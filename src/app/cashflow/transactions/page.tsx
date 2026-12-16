import {
  computeAccountBalances,
  computeOpenItemSummaries,
} from '@/domain/cashflow';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getCashflowDataset } from '@/lib/cashflow/dal';
import { TransactionsClient } from './TransactionsClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Transactions' };

type SearchParams = Promise<{
  new?: string;
  project?: string;
  status?: string;
  account?: string;
  txn?: string;
}>;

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

  const accountBalances = computeAccountBalances(data.accounts, data.transactions, data.todayIso);
  const openItems = computeOpenItemSummaries(data.openItems, data.settlements, data.transactions);

  return (
    <TransactionsClient
      role={session.profile.role}
      currentUserId={session.userId}
      accounts={accountBalances}
      projects={data.projects}
      categories={data.categories}
      projectAccounts={data.projectAccounts}
      openItems={openItems}
      transactions={data.transactions}
      documents={data.documents}
      drafts={data.drafts}
      todayIso={data.todayIso}
      initialNewOpen={params.new === '1'}
      initialProjectId={params.project ?? ''}
      initialStatus={params.status ?? ''}
      initialAccountId={params.account ?? ''}
      initialTxnQuery={params.txn ?? ''}
    />
  );
}
