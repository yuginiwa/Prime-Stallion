import { computeAccountBalances } from '@/domain/cashflow';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getCashflowDataset } from '@/lib/cashflow/dal';
import { NewProjectWizard } from './NewProjectWizard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New Project' };

export default async function NewProjectPage() {
  const [session, data] = await Promise.all([
    requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/cashflow/projects/new' }),
    getCashflowDataset('/cashflow/projects/new'),
  ]);

  const accountBalances = computeAccountBalances(data.accounts, data.transactions, data.todayIso);
  const nextNumber = String(data.projects.length + 1).padStart(3, '0');
  const suggestedCode = `PS-${nextNumber}`;

  return (
    <NewProjectWizard
      role={session.profile.role}
      accounts={accountBalances}
      suggestedCode={suggestedCode}
      todayIso={data.todayIso}
    />
  );
}
