import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getCashflowDataset } from '@/lib/cashflow/dal';
import { ReportsClient } from './ReportsClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Reports' };

export default async function ReportsPage() {
  const [session, data] = await Promise.all([
    requireCashflowSession({ nextPath: '/cashflow/reports' }),
    getCashflowDataset('/cashflow/reports'),
  ]);

  return (
    <ReportsClient
      role={session.profile.role}
      canExportPacks={
        session.profile.role === 'admin' || Boolean(session.profile.can_export_doc_packs)
      }
      accounts={data.accounts}
      projects={data.projects}
      categories={data.categories}
      transactions={data.transactions}
      documents={data.documents}
      proofExceptions={data.proofExceptions}
      todayIso={data.todayIso}
      preparedBy={session.profile.full_name}
    />
  );
}
