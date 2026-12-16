import {
  computeDashboardMetrics,
  computeOpenItemSummaries,
} from '@/domain/cashflow';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getCashflowDataset } from '@/lib/cashflow/dal';
import { OverviewClient } from './OverviewClient';

export const dynamic = 'force-dynamic';

export default async function CashflowOverviewPage() {
  const [session, data] = await Promise.all([
    requireCashflowSession({ nextPath: '/cashflow' }),
    getCashflowDataset('/cashflow'),
  ]);

  const metrics = computeDashboardMetrics(
    data.accounts,
    data.projects,
    data.categories,
    data.transactions,
    data.todayIso,
    {
      openItems: data.openItems,
      settlements: data.settlements,
      changeOrders: data.changeOrders,
    },
  );

  const openItemSummaries = computeOpenItemSummaries(
    data.openItems,
    data.settlements,
    data.transactions,
  );

  return (
    <OverviewClient
      role={session.profile.role}
      todayIso={data.todayIso}
      v2SchemaReady={data.v2SchemaReady}
      accounts={metrics.accountBalances}
      projects={data.projects}
      projectPositions={metrics.projectPositions}
      categories={data.categories}
      projectAccounts={data.projectAccounts}
      openItems={openItemSummaries}
      transactions={data.transactions}
      documents={data.documents}
      proofExceptions={data.proofExceptions}
      drafts={data.drafts}
      forecast7={metrics.forecast7}
      forecast30={metrics.forecast30}
      forecast60={metrics.forecast60}
      retentionEscrowCents={metrics.retentionEscrowCents}
      costGroupTotals={metrics.costGroupTotals}
      monthlySeries={metrics.monthlySeries}
    />
  );
}
