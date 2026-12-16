import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getQuantitySetDetail } from '@/lib/quantities/dal';
import { BomClient } from './BomClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Bill of Materials' };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ rev?: string }> };

export default async function BomPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const revNo = sp.rev ? Number(sp.rev) : undefined;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/quantities/${id}/bom` }),
    getQuantitySetDetail(id, revNo, `/quantities/${id}/bom`),
  ]);

  if (!detail) notFound();

  return <BomClient role={session.profile.role} detail={detail} />;
}
