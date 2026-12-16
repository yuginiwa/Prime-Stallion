import type { Metadata } from 'next';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { EstimatesShell } from './EstimatesShell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    default: 'Construction Cost Estimator',
    template: '%s · Cost Estimator · Prime Stallion',
  },
  description: 'Private preliminary construction cost estimator for Prime Stallion sales and engineering.',
  robots: { index: false, follow: false, nocache: true },
};

export default async function EstimatesLayout({ children }: { children: React.ReactNode }) {
  const session = await requireCashflowSession({ nextPath: '/estimates' });

  return (
    <EstimatesShell profile={session.profile} mfaEnrolled={session.mfaEnrolled}>
      {children}
    </EstimatesShell>
  );
}
