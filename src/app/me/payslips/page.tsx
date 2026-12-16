import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getPayrollDataset } from '@/lib/payroll/dal';
import { MyPayslipsClient } from './MyPayslipsClient';

export const dynamic = 'force-dynamic';

export default async function MyPayslipsPage() {
  const session = await requireCashflowSession({ nextPath: '/me/payslips' });
  const dataset = await getPayrollDataset({
    userId: session.userId,
    includeRestrictedFinancials: false,
  });

  // Strictly scope to the signed-in employee's OWN records ONLY (P16)!
  const myWorker = dataset.myWorker;
  const myStatements = myWorker
    ? dataset.statements.filter((s) => s.worker_id === myWorker.id)
    : [];
  const mySegments = myWorker
    ? dataset.segments.filter((s) => s.worker_id === myWorker.id)
    : [];
  const myDisputes = myWorker
    ? dataset.disputes.filter((d) => d.worker_id === myWorker.id)
    : [];

  return (
    <MyPayslipsClient
      myWorker={myWorker}
      myStatements={myStatements}
      mySegments={mySegments}
      myDisputes={myDisputes}
    />
  );
}
