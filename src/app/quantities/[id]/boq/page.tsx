import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getQuantitySetDetail } from '@/lib/quantities/dal';
import { BoqClient } from './BoqClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Bill of Quantities' };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ rev?: string }> };

export default async function BoqPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const revNo = sp.rev ? Number(sp.rev) : undefined;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/quantities/${id}/boq` }),
    getQuantitySetDetail(id, revNo, `/quantities/${id}/boq`),
  ]);

  if (!detail) notFound();

  return <BoqClient role={session.profile.role} detail={detail} />;
}
