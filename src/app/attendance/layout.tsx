import { requireCashflowSession } from '@/lib/cashflow/auth';
import { PayrollShell } from '@/app/payroll/PayrollShell';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Site Attendance | Prime Stallion',
  robots: { index: false, follow: false },
};

export default async function AttendanceLayout({ children }: { children: React.ReactNode }) {
  const session = await requireCashflowSession({ nextPath: '/attendance/today' });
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
