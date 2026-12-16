import { requireCashflowSession } from '@/lib/cashflow/auth';
import { AfterSalesShell } from './AfterSalesShell';

export default async function AfterSalesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireCashflowSession({ nextPath: '/after-sales' });

  return (
    <AfterSalesShell
      fullName={session.profile.full_name}
      role={session.profile.role}
      mfaEnrolled={session.mfaEnrolled}
    >
      {children}
    </AfterSalesShell>
  );
}
