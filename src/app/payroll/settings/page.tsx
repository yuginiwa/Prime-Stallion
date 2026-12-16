import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getPayrollDataset } from '@/lib/payroll/dal';
import { SettingsClient } from './SettingsClient';

export const dynamic = 'force-dynamic';

export default async function PayrollSettingsPage() {
  const session = await requireCashflowSession({ nextPath: '/payroll/settings' });
  const isPayrollStaff = session.profile.role === 'admin' || session.profile.role === 'encoder';
  const dataset = await getPayrollDataset({
    userId: session.userId,
    includeRestrictedFinancials: isPayrollStaff,
  });

  return (
    <SettingsClient
      role={session.profile.role}
      dataset={dataset}
      todayIso={getManilaTodayIso()}
    />
  );
}
