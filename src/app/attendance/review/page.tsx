import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getPayrollDataset } from '@/lib/payroll/dal';
import { ReviewClient } from './ReviewClient';

export const dynamic = 'force-dynamic';

export default async function AttendanceReviewPage() {
  const session = await requireCashflowSession({ nextPath: '/attendance/review' });
  const dataset = await getPayrollDataset({
    userId: session.userId,
    includeRestrictedFinancials: false,
  });

  return <ReviewClient role={session.profile.role} dataset={dataset} />;
}
