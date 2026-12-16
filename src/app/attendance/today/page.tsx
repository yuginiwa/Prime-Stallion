import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getPayrollDataset } from '@/lib/payroll/dal';
import { TodayClient } from './TodayClient';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ project?: string }> };

export default async function AttendanceTodayPage({ searchParams }: Props) {
  const [session, sp] = await Promise.all([
    requireCashflowSession({ nextPath: '/attendance/today' }),
    searchParams,
  ]);

  // Strictly FALSE for includeRestrictedFinancials: site view NEVER receives salary or bank data!
  const dataset = await getPayrollDataset({
    userId: session.userId,
    includeRestrictedFinancials: false,
  });

  return (
    <TodayClient
      role={session.profile.role}
      dataset={dataset}
      todayIso={getManilaTodayIso()}
      initialProjectId={sp.project ?? ''}
    />
  );
}
