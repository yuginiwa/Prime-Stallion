import { requireCashflowSession } from '@/lib/cashflow/auth';
import { PayrollShell } from './PayrollShell';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Payroll & Attendance | Prime Stallion',
  robots: { index: false, follow: false },
};

export default async function PayrollLayout({ children }: { children: React.ReactNode }) {
  const session = await requireCashflowSession({ nextPath: '/payroll' });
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
