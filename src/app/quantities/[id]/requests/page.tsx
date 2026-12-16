import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getQuantitySetDetail } from '@/lib/quantities/dal';
import { RequestsClient } from './RequestsClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Material Requests' };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ rev?: string }> };

export default async function RequestsPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const revNo = sp.rev ? Number(sp.rev) : undefined;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/quantities/${id}/requests` }),
    getQuantitySetDetail(id, revNo, `/quantities/${id}/requests`),
  ]);

  if (!detail) notFound();

  return <RequestsClient role={session.profile.role} detail={detail} />;
}
