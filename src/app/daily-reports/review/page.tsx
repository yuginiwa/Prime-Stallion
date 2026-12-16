import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getDcrDataset } from '@/lib/daily-reports/dal';
import { ReviewQueueClient } from './ReviewQueueClient';

export const dynamic = 'force-dynamic';

export default async function DailyReportsReviewPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/daily-reports/review' }),
    getDcrDataset(),
  ]);

  return (
    <ReviewQueueClient
      userId={session.userId}
      role={session.profile.role}
      dataset={dataset}
    />
  );
}
