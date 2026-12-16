import type { EstimationMode } from '@/domain/estimates';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getRatesDataset } from '@/lib/estimates/dal';
import { EstimateCalculatorClient } from './EstimateCalculatorClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New Estimate Calculator' };

type SearchParams = Promise<{ mode?: string }>;

export default async function NewEstimatePage({ searchParams }: { searchParams: SearchParams }) {
  const [params, session, ratesData] = await Promise.all([
    searchParams,
    requireCashflowSession({ nextPath: '/estimates/new' }),
    getRatesDataset('/estimates/new'),
  ]);

  const initialMode: EstimationMode =
    params.mode === 'budget_first' || params.mode === 'lot_only' ? params.mode : 'known_area';

  return (
    <EstimateCalculatorClient
      role={session.profile.role}
      rates={ratesData.rates}
      todayIso={ratesData.todayIso}
      initialMode={initialMode}
    />
  );
}
