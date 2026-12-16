import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getPmProjectDetail } from '@/lib/pm/dal';
import { PmDiaryClient } from './PmDiaryClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Daily Site Report' };

type Props = { params: Promise<{ id: string }> };

export default async function PmDiaryPage({ params }: Props) {
  const { id } = await params;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/pm/${id}/diary` }),
    getPmProjectDetail(id, `/pm/${id}/diary`),
  ]);

  if (!detail) notFound();

  return <PmDiaryClient role={session.profile.role} detail={detail} />;
}
