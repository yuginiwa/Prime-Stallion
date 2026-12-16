import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getPmProjectDetail } from '@/lib/pm/dal';
import { PmTurnoverClient } from './PmTurnoverClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Turnover & Warranty' };

type Props = { params: Promise<{ id: string }> };

export default async function PmTurnoverPage({ params }: Props) {
  const { id } = await params;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/pm/${id}/turnover` }),
    getPmProjectDetail(id, `/pm/${id}/turnover`),
  ]);

  if (!detail) notFound();

  return <PmTurnoverClient role={session.profile.role} detail={detail} />;
}
