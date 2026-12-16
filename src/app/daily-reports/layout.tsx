import { requireCashflowSession } from '@/lib/cashflow/auth';
import { DcrShell } from './DcrShell';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Daily Construction Reports | Prime Stallion',
  robots: { index: false, follow: false },
};

export default async function DailyReportsLayout({ children }: { children: React.ReactNode }) {
  const session = await requireCashflowSession({ nextPath: '/daily-reports' });
  return (
    <DcrShell
      fullName={session.profile.full_name}
      role={session.profile.role}
      mfaEnrolled={session.mfaEnrolled}
    >
      {children}
    </DcrShell>
  );
}
