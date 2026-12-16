import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getDcrDataset } from '@/lib/daily-reports/dal';
import { NewDcrClient } from './NewDcrClient';

export const dynamic = 'force-dynamic';

export default async function NewDailyReportPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/daily-reports/new' }),
    getDcrDataset(),
  ]);

  return (
    <NewDcrClient
      role={session.profile.role}
      dataset={dataset}
      todayIso={getManilaTodayIso()}
    />
  );
}
