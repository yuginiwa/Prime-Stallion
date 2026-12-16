import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getProcurementDataset } from '@/lib/procurement/dal';
import { InvoiceReviewClient } from './InvoiceReviewClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Invoice Review' };

type Props = { params: Promise<{ id: string }> };

export default async function InvoiceReviewPage({ params }: Props) {
  const { id } = await params;
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: `/procurement/invoices/${id}` }),
    getProcurementDataset(`/procurement/invoices/${id}`),
  ]);

  const invoice = dataset.invoices.find((i) => i.id === id);
  if (!invoice) notFound();
  const order = dataset.orders.find((o) => o.id === invoice.order_id);
  if (!order) notFound();
  const orderLines = dataset.orderLines.filter((l) => l.order_id === order.id);
  const latestReceipt = dataset.receipts.find((r) => r.order_id === order.id) ?? null;

  return (
    <InvoiceReviewClient
      role={session.profile.role}
      invoice={invoice}
      order={order}
      orderLines={orderLines}
      latestReceipt={latestReceipt}
    />
  );
}
