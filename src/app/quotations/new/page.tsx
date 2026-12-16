import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getQuotationTemplatesDataset } from '@/lib/quotations/dal';
import { QuotationEditorClient } from './QuotationEditorClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New Quotation' };

type SearchParams = Promise<{ demo?: string; fromEstimate?: string }>;

export default async function NewQuotationPage({ searchParams }: { searchParams: SearchParams }) {
  const [params, session, data] = await Promise.all([
    searchParams,
    requireCashflowSession({ nextPath: '/quotations/new' }),
    getQuotationTemplatesDataset('/quotations/new'),
  ]);

  return (
    <QuotationEditorClient
      role={session.profile.role}
      templates={data.templates}
      importableEstimates={data.importableEstimates}
      todayIso={data.todayIso}
      loadSilangDemo={params.demo === 'silang'}
      preselectedEstimateId={params.fromEstimate ?? ''}
    />
  );
}
