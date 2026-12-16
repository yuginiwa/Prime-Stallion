import { computeProjectPositions } from '@/domain/cashflow';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getCashflowDataset } from '@/lib/cashflow/dal';
import { ProjectsClient } from './ProjectsClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Projects' };

export default async function CashflowProjectsPage() {
  const [session, data] = await Promise.all([
    requireCashflowSession({ nextPath: '/cashflow/projects' }),
    getCashflowDataset('/cashflow/projects'),
  ]);

  const positions = computeProjectPositions(data.projects, data.transactions, {
    categories: data.categories,
    accounts: data.accounts,
    openItems: data.openItems,
    settlements: data.settlements,
    changeOrders: data.changeOrders,
  });

  return <ProjectsClient role={session.profile.role} positions={positions} />;
}
