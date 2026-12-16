import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getDcrDataset } from '@/lib/daily-reports/dal';
import { ExportsClient } from './ExportsClient';

export const dynamic = 'force-dynamic';

export default async function DailyReportsExportsPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/daily-reports/exports' }),
    getDcrDataset(),
  ]);

  return <ExportsClient role={session.profile.role} dataset={dataset} />;
}
