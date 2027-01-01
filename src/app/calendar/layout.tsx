import { requireCashflowSession } from '@/lib/cashflow/auth';
import { CalendarShell } from './CalendarShell';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Company Calendar | Prime Stallion',
  robots: { index: false, follow: false },
};

export default async function CalendarLayout({ children }: { children: React.ReactNode }) {
  const session = await requireCashflowSession({ nextPath: '/calendar' });
  return (
    <CalendarShell
      fullName={session.profile.full_name}
      role={session.profile.role}
      mfaEnrolled={session.mfaEnrolled}
    >
      {children}
    </CalendarShell>
  );
}
