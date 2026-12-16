import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getPmProjectDetail } from '@/lib/pm/dal';
import { PmIssuesClient } from './PmIssuesClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Issues & Materials' };

type Props = { params: Promise<{ id: string }> };

export default async function PmIssuesPage({ params }: Props) {
  const { id } = await params;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/pm/${id}/issues` }),
    getPmProjectDetail(id, `/pm/${id}/issues`),
  ]);

  if (!detail) notFound();

  return <PmIssuesClient role={session.profile.role} detail={detail} />;
}
