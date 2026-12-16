import type { Metadata } from 'next';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { CashflowShell } from './CashflowShell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    default: 'Cash Flow Monitor',
    template: '%s | Cash Flow · Prime Stallion',
  },
  robots: { index: false, follow: false, nocache: true },
};

export default async function CashflowLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireCashflowSession({ nextPath: '/cashflow' });

  return (
    <CashflowShell profile={session.profile} mfaEnrolled={session.mfaEnrolled}>
      {children}
    </CashflowShell>
  );
}
