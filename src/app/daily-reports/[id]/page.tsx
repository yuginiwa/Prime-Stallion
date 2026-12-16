import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getDcrDataset } from '@/lib/daily-reports/dal';
import { ReportDetailClient } from './ReportDetailClient';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export default async function DailyReportDetailPage({ params }: Props) {
  const [{ id }, session, dataset] = await Promise.all([
    params,
    requireCashflowSession({ nextPath: '/daily-reports' }),
    getDcrDataset(),
  ]);

  const report = dataset.reports.find((r) => r.id === id);
  if (!report) notFound();

  const claims = dataset.claims.filter((c) => c.report_id === report.id);
  const events = dataset.events.filter((e) => e.report_id === report.id);
  const evidence = dataset.evidence.filter((p) => p.report_id === report.id);

  return (
    <ReportDetailClient
      role={session.profile.role}
      report={report}
      claims={claims}
      events={events}
      evidence={evidence}
    />
  );
}
