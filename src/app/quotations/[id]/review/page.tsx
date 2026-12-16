import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getQuotationDetail } from '@/lib/quotations/dal';
import { QuotationReviewClient } from './QuotationReviewClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Review & Client Preview' };

type Props = { params: Promise<{ id: string }> };

export default async function QuotationReviewPage({ params }: Props) {
  const { id } = await params;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/quotations/${id}/review` }),
    getQuotationDetail(id, `/quotations/${id}/review`),
  ]);

  if (!detail) notFound();

  return <QuotationReviewClient role={session.profile.role} detail={detail} />;
}
