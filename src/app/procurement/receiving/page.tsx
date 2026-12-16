import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getProcurementDataset } from '@/lib/procurement/dal';
import { ReceivingClient } from './ReceivingClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Receive on Site' };

type Props = { searchParams: Promise<{ order?: string }> };

export default async function ProcurementReceivingPage({ searchParams }: Props) {
  const sp = await searchParams;
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/procurement/receiving' }),
    getProcurementDataset('/procurement/receiving'),
  ]);

  return (
    <ReceivingClient
      role={session.profile.role}
      dataset={dataset}
      initialOrderId={sp.order ?? ''}
    />
  );
}
