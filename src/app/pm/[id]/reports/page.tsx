import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getPmProjectDetail } from '@/lib/pm/dal';
import { PmReportsClient } from './PmReportsClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Weekly Reports & Client Updates' };

type Props = { params: Promise<{ id: string }> };

export default async function PmReportsPage({ params }: Props) {
  const { id } = await params;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/pm/${id}/reports` }),
    getPmProjectDetail(id, `/pm/${id}/reports`),
  ]);

  if (!detail) notFound();

  return <PmReportsClient role={session.profile.role} detail={detail} />;
}
