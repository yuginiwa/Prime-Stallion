import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getPmPortfolioDataset } from '@/lib/pm/dal';
import { PmPortfolioClient } from './PmPortfolioClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Portfolio' };

export default async function PmPortfolioPage() {
  const [session, data] = await Promise.all([
    requireCashflowSession({ nextPath: '/pm' }),
    getPmPortfolioDataset('/pm'),
  ]);

  return <PmPortfolioClient role={session.profile.role} data={data} />;
}
