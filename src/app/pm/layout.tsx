import type { Metadata } from 'next';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { PmShell } from './PmShell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    default: 'Project Management',
    template: '%s · Projects · Prime Stallion',
  },
  description: 'Private construction project management, schedules, site diary, and turnover console.',
  robots: { index: false, follow: false, nocache: true },
};

export default async function PmLayout({ children }: { children: React.ReactNode }) {
  const session = await requireCashflowSession({ nextPath: '/pm' });

  return (
    <PmShell profile={session.profile} mfaEnrolled={session.mfaEnrolled}>
      {children}
    </PmShell>
  );
}
