import { notFound } from 'next/navigation';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getPmProjectDetail } from '@/lib/pm/dal';
import { PmFilesClient } from './PmFilesClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Controlled Drawings & Files' };

type Props = { params: Promise<{ id: string }> };

export default async function PmFilesPage({ params }: Props) {
  const { id } = await params;
  const [session, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/pm/${id}/files` }),
    getPmProjectDetail(id, `/pm/${id}/files`),
  ]);

  if (!detail) notFound();

  return <PmFilesClient role={session.profile.role} detail={detail} />;
}
