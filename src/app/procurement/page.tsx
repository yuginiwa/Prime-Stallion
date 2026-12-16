import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getProcurementDataset } from '@/lib/procurement/dal';
import { ProcurementDashboardClient } from './ProcurementDashboardClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Dashboard' };

type Props = { searchParams: Promise<{ project?: string }> };

export default async function ProcurementDashboardPage({ searchParams }: Props) {
  const sp = await searchParams;
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/procurement' }),
    getProcurementDataset('/procurement'),
  ]);

  return (
    <ProcurementDashboardClient
      role={session.profile.role}
      dataset={dataset}
      initialProjectId={sp.project ?? ''}
    />
  );
}
