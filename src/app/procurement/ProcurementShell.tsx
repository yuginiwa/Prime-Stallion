'use client';

import { WorkspaceShell, type WorkspaceNavItem } from '@/components/WorkspaceShell';
import type { UserRole } from '@/domain/cashflow';

const NAV_ITEMS: WorkspaceNavItem[] = [
  { href: '/procurement', label: 'Dashboard', exact: true },
  { href: '/procurement/requests', label: 'Requests' },
  { href: '/procurement/receiving', label: 'Receiving' },
  { href: '/procurement/suppliers', label: 'Suppliers' },
  { href: '/procurement/reports', label: 'Reports' },
];

export function ProcurementShell({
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
      toolName="Procurement"
      toolHref="/procurement"
      toolIcon="proc"
      navItems={NAV_ITEMS}
      navLabel="Procurement navigation"
      fullName={fullName}
      role={role}
      mfaEnrolled={mfaEnrolled}
    >
      {children}
    </WorkspaceShell>
  );
}
