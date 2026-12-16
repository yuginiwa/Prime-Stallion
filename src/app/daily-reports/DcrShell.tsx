'use client';

import { WorkspaceShell, type WorkspaceNavItem } from '@/components/WorkspaceShell';
import type { UserRole } from '@/domain/cashflow';

const NAV_ITEMS: WorkspaceNavItem[] = [
  { href: '/daily-reports', label: 'Inbox', exact: true },
  { href: '/daily-reports/new', label: 'New Shift' },
  { href: '/daily-reports/review', label: 'Review Queue' },
  { href: '/daily-reports/photos', label: 'Photo Log' },
  { href: '/daily-reports/exports', label: 'Exports & Client' },
];

export function DcrShell({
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
      toolName="Daily Reports"
      toolHref="/daily-reports"
      toolIcon="daily"
      navItems={NAV_ITEMS}
      navLabel="Daily Construction Reports navigation"
      fullName={fullName}
      role={role}
      mfaEnrolled={mfaEnrolled}
    >
      {children}
    </WorkspaceShell>
  );
}
