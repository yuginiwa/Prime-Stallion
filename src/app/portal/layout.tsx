import type { Metadata } from 'next';
import { requireCashflowSession } from '@/lib/cashflow/auth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    default: 'Internal Tools Portal',
    template: '%s · Prime Stallion Tools',
  },
  description: 'Private workspace launcher for Prime Stallion Construction internal operations.',
  robots: { index: false, follow: false, nocache: true },
};

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  await requireCashflowSession({ nextPath: '/portal' });
  return <>{children}</>;
}
