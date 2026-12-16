import { requireCashflowSession } from '@/lib/cashflow/auth';
import { InventoryShell } from './InventoryShell';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Inventory Management | Prime Stallion',
  robots: { index: false, follow: false },
};

export default async function InventoryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireCashflowSession({ nextPath: '/inventory' });
  return (
    <InventoryShell
      fullName={session.profile.full_name}
      role={session.profile.role}
      mfaEnrolled={session.mfaEnrolled}
    >
      {children}
    </InventoryShell>
  );
}
