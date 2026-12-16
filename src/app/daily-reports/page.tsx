import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getDcrDataset } from '@/lib/daily-reports/dal';
import { DcrInboxClient } from './DcrInboxClient';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ project?: string }> };

export default async function DailyReportsInboxPage({ searchParams }: Props) {
  const [session, dataset, sp] = await Promise.all([
    requireCashflowSession({ nextPath: '/daily-reports' }),
    getDcrDataset(),
    searchParams,
  ]);

  return (
    <DcrInboxClient
      role={session.profile.role}
      dataset={dataset}
      todayIso={getManilaTodayIso()}
      initialProjectId={sp.project ?? ''}
    />
  );
}
