import type { Metadata } from 'next';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { ProcurementShell } from './ProcurementShell';

export const metadata: Metadata = {
  title: { default: 'Procurement Management', template: '%s · Prime Stallion Procurement' },
  robots: { index: false, follow: false },
};

export default async function ProcurementLayout({ children }: { children: React.ReactNode }) {
  const session = await requireCashflowSession({ nextPath: '/procurement' });
  return (
    <ProcurementShell
      fullName={session.profile.full_name}
      role={session.profile.role}
      mfaEnrolled={session.mfaEnrolled}
    >
      {children}
    </ProcurementShell>
  );
}
