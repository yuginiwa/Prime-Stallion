import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getQuantitySetDetail } from '@/lib/quantities/dal';
import { TakeoffClient } from './TakeoffClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Takeoff Measurements' };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ rev?: string }> };

export default async function TakeoffPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const revNo = sp.rev ? Number(sp.rev) : undefined;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/quantities/${id}/takeoff` }),
    getQuantitySetDetail(id, revNo, `/quantities/${id}/takeoff`),
  ]);

  if (!detail) notFound();

  return <TakeoffClient role={session.profile.role} detail={detail} />;
}
