import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getPmProjectDetail } from '@/lib/pm/dal';
import { PmScheduleClient } from './PmScheduleClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Schedule & Gantt' };

type Props = { params: Promise<{ id: string }> };

export default async function PmSchedulePage({ params }: Props) {
  const { id } = await params;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/pm/${id}/schedule` }),
    getPmProjectDetail(id, `/pm/${id}/schedule`),
  ]);

  if (!detail) notFound();

  return <PmScheduleClient role={session.profile.role} detail={detail} />;
}
