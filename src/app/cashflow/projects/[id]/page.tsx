import { notFound } from 'next/navigation';
import {
  computeAccountBalances,
  computeOpenItemSummaries,
  computeProjectPositions,
} from '@/domain/cashflow';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getCashflowDataset } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { ProjectWorkspaceClient } from './ProjectWorkspaceClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Project Workspace' };

type Props = { params: Promise<{ id: string }> };

export default async function ProjectWorkspacePage({ params }: Props) {
  const { id } = await params;
  const [session, data] = await Promise.all([
    requireCashflowSession({ nextPath: `/cashflow/projects/${id}` }),
    getCashflowDataset(`/cashflow/projects/${id}`),
  ]);

  const positions = computeProjectPositions(data.projects, data.transactions, {
    categories: data.categories,
    accounts: data.accounts,
    openItems: data.openItems,
    settlements: data.settlements,
    changeOrders: data.changeOrders,
  });

  const project = positions.find((p) => p.id === id);
  if (!project) notFound();

  const accountBalances = computeAccountBalances(data.accounts, data.transactions, data.todayIso);
  const allOpenItems = computeOpenItemSummaries(
    data.openItems,
    data.settlements,
    data.transactions,
  );
  const projectOpenItems = allOpenItems.filter((item) => item.project_id === id);
  const projectTransactions = data.transactions.filter((t) => t.project_id === id);

  let linkedPmProjectId: string | null = null;
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const pmRes = await supabase
      .from('pm_projects')
      .select('id')
      .eq('cf_project_id', id)
      .maybeSingle<{ id: string }>();
    if (!pmRes.error && pmRes.data?.id) {
      linkedPmProjectId = pmRes.data.id;
    }
  }

  return (
    <ProjectWorkspaceClient
      role={session.profile.role}
      project={project}
      allProjects={data.projects}
      accounts={accountBalances}
      categories={data.categories}
      projectAccounts={data.projectAccounts}
      projectOpenItems={projectOpenItems}
      projectTransactions={projectTransactions}
      allTransactions={data.transactions}
      drafts={data.drafts}
      todayIso={data.todayIso}
      linkedPmProjectId={linkedPmProjectId}
    />
  );
}
