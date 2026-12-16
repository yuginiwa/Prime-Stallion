import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getProcurementDataset } from '@/lib/procurement/dal';
import { RfqCompareClient } from './RfqCompareClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Compare Supplier Offers' };

type Props = { params: Promise<{ id: string }> };

export default async function RfqComparePage({ params }: Props) {
  const { id } = await params;
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: `/procurement/rfq/${id}` }),
    getProcurementDataset(`/procurement/rfq/${id}`),
  ]);

  const rfq = dataset.rfqs.find((r) => r.id === id);
  if (!rfq) notFound();
  const request = dataset.requests.find((r) => r.id === rfq.request_id);
  if (!request) notFound();

  const offers = dataset.offers.filter((o) => o.rfq_id === rfq.id);
  const existingOrder = dataset.orders.find((o) => o.rfq_id === rfq.id) ?? null;

  return (
    <RfqCompareClient
      role={session.profile.role}
      rfq={rfq}
      request={request}
      offers={offers}
      existingOrder={existingOrder}
      todayIso={dataset.todayIso}
    />
  );
}
