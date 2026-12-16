'use client';

import { WorkspaceShell, type WorkspaceNavItem } from '@/components/WorkspaceShell';
import type { UserRole } from '@/domain/cashflow';

const NAV_ITEMS: WorkspaceNavItem[] = [
  { href: '/inventory', label: 'Stock', matchPrefix: '/inventory/items' },
  { href: '/inventory/movements/new', label: 'Movements' },
  { href: '/inventory/reservations', label: 'Reservations' },
  { href: '/inventory/transfers', label: 'Transfers' },
  { href: '/inventory/tools', label: 'Tools' },
  { href: '/inventory/counts', label: 'Counts' },
  { href: '/inventory/reports', label: 'Reports' },
  { href: '/inventory/settings', label: 'Settings' },
];

export function InventoryShell({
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
      toolName="Inventory"
      toolHref="/inventory"
      toolIcon="inventory"
      navItems={NAV_ITEMS}
      navLabel="Inventory navigation"
      fullName={fullName}
      role={role}
      mfaEnrolled={mfaEnrolled}
    >
      {children}
    </WorkspaceShell>
  );
}
