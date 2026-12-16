import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getPmPortfolioDataset } from '@/lib/pm/dal';
import { PmNewProjectClient } from './PmNewProjectClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New Project Workspace' };

export default async function PmNewProjectPage() {
  const [, data] = await Promise.all([
    requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm/new' }),
    getPmPortfolioDataset('/pm/new'),
  ]);

  return (
    <PmNewProjectClient
      unlinkedCfProjects={data.unlinkedCfProjects}
      todayIso={data.todayIso}
    />
  );
}
