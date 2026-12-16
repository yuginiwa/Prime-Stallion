import { WorkspaceShell } from '@/components/WorkspaceShell';
import { requireCashflowSession } from '@/lib/cashflow/auth';

export default async function ServiceTechLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireCashflowSession({ nextPath: '/after-sales' });
  const isStaff = session.profile.role === 'admin' || session.profile.role === 'encoder';

  return (
    <WorkspaceShell
      toolName="Technician Work Order"
      toolHref="/after-sales/calendar"
      toolIcon="aftersales"
      navItems={isStaff ? [{ href: '/after-sales/calendar', label: '‹ Visits & Dispatch' }] : []}
      navLabel="Technician visit navigation"
      fullName={session.profile.full_name}
      role={session.profile.role}
      roleLabel="Limited Visit View"
      showStaffSwitcher={false}
    >
      {children}
    </WorkspaceShell>
  );
}
