import { AfterSalesShell } from '@/app/after-sales/AfterSalesShell';
import { requireCashflowSession } from '@/lib/cashflow/auth';

export default async function ClientAccessAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireCashflowSession({ nextPath: '/admin/client-access' });

  return (
    <AfterSalesShell
      fullName={session.profile.full_name}
      role={session.profile.role}
      mfaEnrolled={session.mfaEnrolled}
    >
      {children}
    </AfterSalesShell>
  );
}
