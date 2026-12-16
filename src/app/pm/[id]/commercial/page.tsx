import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getPmProjectDetail } from '@/lib/pm/dal';
import { PmCommercialClient } from './PmCommercialClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Commercial & Billing' };

type Props = { params: Promise<{ id: string }> };

export default async function PmCommercialPage({ params }: Props) {
  const { id } = await params;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/pm/${id}/commercial` }),
    getPmProjectDetail(id, `/pm/${id}/commercial`),
  ]);

  if (!detail) notFound();

  return <PmCommercialClient role={session.profile.role} detail={detail} />;
}
