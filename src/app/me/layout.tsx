import { requireCashflowSession } from '@/lib/cashflow/auth';
import { PayrollShell } from '@/app/payroll/PayrollShell';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'My Payslips & Time | Prime Stallion',
  robots: { index: false, follow: false },
};

export default async function MeLayout({ children }: { children: React.ReactNode }) {
  const session = await requireCashflowSession({ nextPath: '/me/payslips' });
  return (
    <PayrollShell
      fullName={session.profile.full_name}
      role={session.profile.role}
      mfaEnrolled={session.mfaEnrolled}
    >
      {children}
    </PayrollShell>
  );
}
