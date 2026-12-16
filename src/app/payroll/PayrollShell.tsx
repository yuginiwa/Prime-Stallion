'use client';

import { WorkspaceShell, type WorkspaceNavItem } from '@/components/WorkspaceShell';
import type { UserRole } from '@/domain/cashflow';

const NAV_ITEMS: WorkspaceNavItem[] = [
  { href: '/payroll', label: 'Overview', exact: true },
  { href: '/attendance/today', label: 'Today' },
  { href: '/attendance/review', label: 'Review' },
  { href: '/payroll/runs', label: 'Pay Runs' },
  { href: '/payroll/payments', label: 'Payments' },
  { href: '/me/payslips', label: 'My Payslips' },
  { href: '/payroll/settings', label: 'Settings' },
];

export function PayrollShell({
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
      toolName="Payroll & Attendance"
      toolHref="/payroll"
      toolIcon="payroll"
      navItems={NAV_ITEMS}
      navLabel="Payroll and Attendance navigation"
      fullName={fullName}
      role={role}
      mfaEnrolled={mfaEnrolled}
    >
      {children}
    </WorkspaceShell>
  );
}
