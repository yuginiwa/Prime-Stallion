import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getQuantitySetDetail } from '@/lib/quantities/dal';
import { ReviewClient } from './ReviewClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Revisions & Exports' };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ rev?: string }> };

export default async function ReviewPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const revNo = sp.rev ? Number(sp.rev) : undefined;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/quantities/${id}/review` }),
    getQuantitySetDetail(id, revNo, `/quantities/${id}/review`),
  ]);

  if (!detail) notFound();

  return <ReviewClient role={session.profile.role} detail={detail} />;
}
