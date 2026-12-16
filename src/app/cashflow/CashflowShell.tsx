'use client';

import { WorkspaceShell, type WorkspaceNavItem } from '@/components/WorkspaceShell';
import type { UserProfile } from '@/domain/cashflow';

const BASE_NAV: WorkspaceNavItem[] = [
  { href: '/cashflow', label: 'Overview', exact: true },
  { href: '/cashflow/transactions', label: 'Transactions' },
  { href: '/cashflow/receipts', label: 'Receipts' },
  { href: '/cashflow/projects', label: 'Projects' },
  { href: '/cashflow/accounts', label: 'Accounts' },
  { href: '/cashflow/reports', label: 'Reports' },
  { href: '/cashflow/security', label: 'Security' },
];

export function CashflowShell({
  profile,
  mfaEnrolled,
  children,
}: {
  profile: UserProfile;
  mfaEnrolled: boolean;
  children: React.ReactNode;
}) {
  const navItems: WorkspaceNavItem[] =
    profile.role === 'admin'
      ? [...BASE_NAV, { href: '/cashflow/admin', label: 'Admin' }]
      : BASE_NAV;

  return (
    <WorkspaceShell
      toolName="Cash Flow"
      toolHref="/cashflow"
      toolIcon="cash"
      navItems={navItems}
      navLabel="Cash flow navigation"
      fullName={profile.full_name}
      role={profile.role}
      mfaEnrolled={mfaEnrolled}
    >
      {children}
    </WorkspaceShell>
  );
}
