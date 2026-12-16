import { computeAccountBalances } from '@/domain/cashflow';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getCashflowDataset } from '@/lib/cashflow/dal';
import { AccountsClient } from './AccountsClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Accounts' };

export default async function AccountsPage() {
  const [session, data] = await Promise.all([
    requireCashflowSession({ nextPath: '/cashflow/accounts' }),
    getCashflowDataset('/cashflow/accounts'),
  ]);

  const balances = computeAccountBalances(data.accounts, data.transactions);

  return (
    <AccountsClient
      role={session.profile.role}
      accounts={balances}
      todayIso={data.todayIso}
    />
  );
}
