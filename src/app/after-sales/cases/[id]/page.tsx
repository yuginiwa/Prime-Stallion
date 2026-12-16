import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getClientCareDataset } from '@/lib/client-care/dal';
import { CaseDetailClient } from './CaseDetailClient';

export const dynamic = 'force-dynamic';

export default async function AfterSalesCaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: `/after-sales/cases/${id}` }),
    getClientCareDataset(),
  ]);

  const foundCase = dataset.cases.find((c) => c.id === id);
  if (!foundCase) notFound();

  return (
    <CaseDetailClient
      userId={session.userId}
      role={session.profile.role}
      serviceCase={foundCase}
      issues={dataset.issues.filter((i) => i.case_id === id)}
      workOrders={dataset.workOrders.filter((w) => w.case_id === id)}
      messages={dataset.messages.filter((m) => m.case_id === id)}
      evidence={dataset.evidence.filter((e) => e.case_id === id)}
    />
  );
}
