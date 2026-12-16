'use client';

import { WorkspaceShell, type WorkspaceNavItem } from '@/components/WorkspaceShell';
import type { UserProfile } from '@/domain/cashflow';

const NAV_ITEMS: WorkspaceNavItem[] = [
  { href: '/quotations', label: 'Dashboard', exact: true },
  { href: '/quotations/new', label: 'New Quotation' },
  { href: '/quotations/settings', label: 'Templates & Rules' },
];

export function QuotationsShell({
  profile,
  mfaEnrolled,
  children,
}: {
  profile: UserProfile;
  mfaEnrolled: boolean;
  children: React.ReactNode;
}) {
  return (
    <WorkspaceShell
      toolName="Quotations"
      toolHref="/quotations"
      toolIcon="quote"
      navItems={NAV_ITEMS}
      navLabel="Quotations navigation"
      fullName={profile.full_name}
      role={profile.role}
      mfaEnrolled={mfaEnrolled}
    >
      {children}
    </WorkspaceShell>
  );
}
