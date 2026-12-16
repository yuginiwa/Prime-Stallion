import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getQuotationDetail } from '@/lib/quotations/dal';
import { QuotationDetailClient } from './QuotationDetailClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Quotation Workspace' };

type Props = { params: Promise<{ id: string }> };

export default async function QuotationDetailPage({ params }: Props) {
  const { id } = await params;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/quotations/${id}` }),
    getQuotationDetail(id, `/quotations/${id}`),
  ]);

  if (!detail) notFound();

  return <QuotationDetailClient role={session.profile.role} detail={detail} />;
}
