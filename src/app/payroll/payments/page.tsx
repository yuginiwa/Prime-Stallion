import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getPayrollDataset } from '@/lib/payroll/dal';
import { PaymentsClient } from './PaymentsClient';

export const dynamic = 'force-dynamic';

export default async function PayrollPaymentsPage() {
  const session = await requireCashflowSession({ nextPath: '/payroll/payments' });
  const isPayrollStaff = session.profile.role === 'admin' || session.profile.role === 'encoder';
  const dataset = await getPayrollDataset({
    userId: session.userId,
    includeRestrictedFinancials: isPayrollStaff,
  });

  return (
    <PaymentsClient
      role={session.profile.role}
      dataset={dataset}
      todayIso={getManilaTodayIso()}
    />
  );
}
