import type {
  CashflowDocType,
  TransactionProofQueueState,
} from '@/domain/cashflow-documents';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getCashflowDataset } from '@/lib/cashflow/dal';
import { ReceiptsClient } from './ReceiptsClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Find a Receipt' };

type Props = {
  searchParams: Promise<{
    q?: string;
    month?: string;
    type?: string;
    queue?: string;
    project?: string;
  }>;
};

export default async function CashflowReceiptsPage({ searchParams }: Props) {
  const [session, data, sp] = await Promise.all([
    requireCashflowSession({ nextPath: '/cashflow/receipts' }),
    getCashflowDataset('/cashflow/receipts'),
    searchParams,
  ]);

  return (
    <ReceiptsClient
      role={session.profile.role}
      permissions={{
        canViewSensitiveDocs: Boolean(session.profile.can_view_sensitive_docs),
        canExportDocPacks: Boolean(session.profile.can_export_doc_packs),
      }}
      transactions={data.transactions}
      documents={data.documents}
      proofExceptions={data.proofExceptions}
      projects={data.projects}
      accounts={data.accounts}
      categories={data.categories}
      documentsSchemaReady={data.documentsSchemaReady}
      activeStorageProvider={data.activeStorageProvider}
      initialQuery={sp.q ?? ''}
      initialMonth={sp.month ?? 'all'}
      initialDocType={(sp.type as CashflowDocType | 'all') || 'all'}
      initialQueue={(sp.queue as TransactionProofQueueState | 'all') || 'all'}
      initialProjectId={sp.project ?? 'all'}
    />
  );
}
