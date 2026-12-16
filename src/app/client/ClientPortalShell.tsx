'use client';

import { WorkspaceShell, type WorkspaceNavItem } from '@/components/WorkspaceShell';
import type { UserRole } from '@/domain/cashflow';

export function ClientPortalShell({
  fullName,
  role,
  canViewBilling,
  children,
}: {
  fullName: string;
  role: UserRole;
  canViewBilling: boolean;
  children: React.ReactNode;
}) {
  const isStaff = role === 'admin' || role === 'encoder';

  const navItems: WorkspaceNavItem[] = [
    { href: '/client', label: 'Home', exact: true },
    { href: '/client/updates', label: 'Updates & Files' },
    { href: '/client/decisions', label: 'Decisions' },
    ...(canViewBilling ? [{ href: '/client/billing', label: 'Billing' }] : []),
    { href: '/client/service/new', label: 'Request Service' },
  ];

  return (
    <WorkspaceShell
      toolName="Client Portal"
      toolHref="/client"
      toolIcon="clientportal"
      navItems={navItems}
      navLabel="Client Portal navigation"
      fullName={fullName}
      role={role}
      roleLabel={isStaff ? `${role} preview` : 'Client'}
      showStaffSwitcher={isStaff}
    >
      {children}
    </WorkspaceShell>
  );
}
