import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getProcurementDataset } from '@/lib/procurement/dal';
import { PoDetailClient } from './PoDetailClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Purchase Order' };

type Props = { params: Promise<{ id: string }> };

export default async function PoDetailPage({ params }: Props) {
  const { id } = await params;
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: `/procurement/orders/${id}` }),
    getProcurementDataset(`/procurement/orders/${id}`),
  ]);

  const order = dataset.orders.find((o) => o.id === id);
  if (!order) notFound();

  const lines = dataset.orderLines.filter((l) => l.order_id === order.id);
  const receipts = dataset.receipts.filter((r) => r.order_id === order.id);
  const invoices = dataset.invoices.filter((i) => i.order_id === order.id);

  return (
    <PoDetailClient
      role={session.profile.role}
      order={order}
      lines={lines}
      receipts={receipts}
      invoices={invoices}
    />
  );
}
