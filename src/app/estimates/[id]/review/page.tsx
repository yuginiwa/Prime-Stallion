import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getEstimateDetail } from '@/lib/estimates/dal';
import { EstimateReviewClient } from './EstimateReviewClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Review & Client Preview' };

type Props = { params: Promise<{ id: string }> };

export default async function EstimateReviewPage({ params }: Props) {
  const { id } = await params;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/estimates/${id}/review` }),
    getEstimateDetail(id, `/estimates/${id}/review`),
  ]);

  if (!detail) notFound();

  return <EstimateReviewClient role={session.profile.role} detail={detail} />;
}
