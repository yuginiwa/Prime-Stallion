'use client';

import { WorkspaceShell, type WorkspaceNavItem } from '@/components/WorkspaceShell';
import type { UserRole } from '@/domain/cashflow';

const NAV_ITEMS: WorkspaceNavItem[] = [
  { href: '/after-sales', label: 'Needs Action', exact: true },
  { href: '/after-sales/register', label: 'Warranty & Turnover' },
  { href: '/after-sales/calendar', label: 'Visits & Dispatch' },
  { href: '/admin/client-access', label: 'Client Access' },
  { href: '/client', label: 'Client Portal View' },
];

export function AfterSalesShell({
  fullName,
  role,
  mfaEnrolled,
  children,
}: {
  fullName: string;
  role: UserRole;
  mfaEnrolled: boolean;
  children: React.ReactNode;
}) {
  return (
    <WorkspaceShell
      toolName="Warranty & After-Sales"
      toolHref="/after-sales"
      toolIcon="aftersales"
      navItems={NAV_ITEMS}
      navLabel="Warranty and After-Sales navigation"
      fullName={fullName}
      role={role}
      mfaEnrolled={mfaEnrolled}
    >
      {children}
    </WorkspaceShell>
  );
}
