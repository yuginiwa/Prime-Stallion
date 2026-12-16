'use client';

import { usePathname } from 'next/navigation';
import { WorkspaceShell, type WorkspaceNavItem } from '@/components/WorkspaceShell';
import type { UserRole } from '@/domain/cashflow';

const TOP_NAV: WorkspaceNavItem[] = [
  { href: '/quantities', label: 'Dashboard', exact: true },
  { href: '/quantities/new', label: 'New Takeoff' },
  { href: '/quantities/library', label: 'Rate Library' },
];

export function QuantitiesShell({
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
  const pathname = usePathname();
  const match = pathname.match(/^\/quantities\/([0-9a-f-]{36})(?:\/|$)/i);
  const activeSetId = match ? match[1] : null;

  const setTabs: WorkspaceNavItem[] = activeSetId
    ? [
        { href: `/quantities/${activeSetId}/takeoff`, label: 'Takeoff' },
        { href: `/quantities/${activeSetId}/boq`, label: 'Work Costs (BOQ)' },
        { href: `/quantities/${activeSetId}/bom`, label: 'Materials (BOM)' },
        { href: `/quantities/${activeSetId}/requests`, label: 'Purchase Requests' },
        { href: `/quantities/${activeSetId}/review`, label: 'Revisions' },
      ]
    : [];

  return (
    <WorkspaceShell
      toolName="BOQ & BOM"
      toolHref="/quantities"
      toolIcon="boq"
      navItems={TOP_NAV}
      subNavItems={setTabs}
      navLabel="BOQ and BOM navigation"
      subNavLabel="Quantity package sections"
      fullName={fullName}
      role={role}
      mfaEnrolled={mfaEnrolled}
    >
      {children}
    </WorkspaceShell>
  );
}
