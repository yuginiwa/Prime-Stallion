import type { Metadata } from 'next';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { QuotationsShell } from './QuotationsShell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    default: 'Quotation Generator',
    template: '%s · Quotations · Prime Stallion',
  },
  description: 'Private construction proposal and quotation generator for Prime Stallion.',
  robots: { index: false, follow: false, nocache: true },
};

export default async function QuotationsLayout({ children }: { children: React.ReactNode }) {
  const session = await requireCashflowSession({ nextPath: '/quotations' });

  return (
    <QuotationsShell profile={session.profile} mfaEnrolled={session.mfaEnrolled}>
      {children}
    </QuotationsShell>
  );
}
