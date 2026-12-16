import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getPayrollDataset } from '@/lib/payroll/dal';
import { RunsClient } from './RunsClient';

export const dynamic = 'force-dynamic';

export default async function PayrollRunsPage() {
  const session = await requireCashflowSession({ nextPath: '/payroll/runs' });
  const isPayrollStaff = session.profile.role === 'admin' || session.profile.role === 'encoder';
  const dataset = await getPayrollDataset({
    userId: session.userId,
    includeRestrictedFinancials: isPayrollStaff,
  });

  return (
    <RunsClient
      userId={session.userId}
      role={session.profile.role}
      dataset={dataset}
      todayIso={getManilaTodayIso()}
    />
  );
}
