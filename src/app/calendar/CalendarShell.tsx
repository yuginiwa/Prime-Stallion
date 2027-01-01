'use client';

import { WorkspaceShell, type WorkspaceNavItem } from '@/components/WorkspaceShell';
import type { UserRole } from '@/domain/cashflow';

const NAV_ITEMS: WorkspaceNavItem[] = [
  { href: '/calendar', label: 'Calendar & Schedule', exact: true },
  { href: '/portal', label: 'All Internal Tools', exact: true },
];

export function CalendarShell({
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
      toolName="Calendar"
      toolHref="/calendar"
      toolIcon="calendar"
      navItems={NAV_ITEMS}
      navLabel="Company Calendar navigation"
      fullName={fullName}
      role={role}
      mfaEnrolled={mfaEnrolled}
    >
      {children}
    </WorkspaceShell>
  );
}
