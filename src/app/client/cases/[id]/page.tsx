import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getClientCareDataset } from '@/lib/client-care/dal';
import { ClientCaseTimelineClient } from './ClientCaseTimelineClient';

export const dynamic = 'force-dynamic';

export default async function ClientCaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: `/client/cases/${id}` }),
    getClientCareDataset(),
  ]);

  const foundCase = dataset.cases.find((c) => c.id === id);
  if (!foundCase) notFound();

  return (
    <ClientCaseTimelineClient
      serviceCase={foundCase}
      issues={dataset.issues.filter((i) => i.case_id === id)}
      workOrders={dataset.workOrders.filter((w) => w.case_id === id)}
      // C03: NEVER pass internal_only staff notes to client timeline!
      messages={dataset.messages.filter((m) => m.case_id === id && m.visibility === 'client_visible')}
    />
  );
}
