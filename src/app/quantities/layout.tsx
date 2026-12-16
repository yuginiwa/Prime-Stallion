import type { Metadata } from 'next';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { QuantitiesShell } from './QuantitiesShell';

export const metadata: Metadata = {
  title: { default: 'BOQ & BOM Generator', template: '%s · Prime Stallion BOQ & BOM' },
  robots: { index: false, follow: false },
};

export default async function QuantitiesLayout({ children }: { children: React.ReactNode }) {
  const session = await requireCashflowSession({ nextPath: '/quantities' });
  return (
    <QuantitiesShell
      fullName={session.profile.full_name}
      role={session.profile.role}
      mfaEnrolled={session.mfaEnrolled}
    >
      {children}
    </QuantitiesShell>
  );
}
