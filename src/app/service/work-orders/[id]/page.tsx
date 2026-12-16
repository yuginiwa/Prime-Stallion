import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getClientCareDataset } from '@/lib/client-care/dal';
import { WorkOrderTechClient } from './WorkOrderTechClient';

export const dynamic = 'force-dynamic';

export default async function ServiceWorkOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: `/service/work-orders/${id}` }),
    getClientCareDataset(),
  ]);

  const wo = dataset.workOrders.find((w) => w.id === id);
  if (!wo) notFound();

  const parentCase = dataset.cases.find((c) => c.id === wo.case_id) ?? null;

  return (
    <WorkOrderTechClient
      role={session.profile.role}
      workOrder={wo}
      caseRef={parentCase?.case_ref ?? 'Case'}
      accessContact={parentCase?.access_authorized_person ?? ''}
      symptom={parentCase?.description ?? ''}
    />
  );
}
