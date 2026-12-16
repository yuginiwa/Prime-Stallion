import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getEstimateDetail } from '@/lib/estimates/dal';
import { EstimateDetailClient } from './EstimateDetailClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Estimate Workspace' };

type Props = { params: Promise<{ id: string }> };

export default async function EstimateDetailPage({ params }: Props) {
  const { id } = await params;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/estimates/${id}` }),
    getEstimateDetail(id, `/estimates/${id}`),
  ]);

  if (!detail) notFound();

  return <EstimateDetailClient role={session.profile.role} detail={detail} />;
}
