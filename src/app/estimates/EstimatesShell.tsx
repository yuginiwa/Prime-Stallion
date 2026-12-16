'use client';

import { WorkspaceShell, type WorkspaceNavItem } from '@/components/WorkspaceShell';
import type { UserProfile } from '@/domain/cashflow';

const NAV_ITEMS: WorkspaceNavItem[] = [
  { href: '/estimates', label: 'Dashboard', exact: true },
  { href: '/estimates/new', label: 'Calculator' },
  { href: '/estimates/settings/rates', label: 'Rate Library' },
];

export function EstimatesShell({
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
      toolName="Cost Estimator"
      toolHref="/estimates"
      toolIcon="estimate"
      navItems={NAV_ITEMS}
      navLabel="Cost estimator navigation"
      fullName={profile.full_name}
      role={profile.role}
      mfaEnrolled={mfaEnrolled}
    >
      {children}
    </WorkspaceShell>
  );
}
