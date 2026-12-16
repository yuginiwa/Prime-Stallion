'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logoutAction } from '@/app/login/actions';
import type { UserRole } from '@/domain/cashflow';
import styles from '@/app/estimates/estimates.module.css';

const NAV_ITEMS = [
  { href: '/payroll', label: 'Overview', exact: true },
  { href: '/attendance/today', label: 'Today', exact: false },
  { href: '/attendance/review', label: 'Review', exact: false },
  { href: '/payroll/runs', label: 'Pay Runs', exact: false },
  { href: '/payroll/payments', label: 'Payments', exact: false },
  { href: '/me/payslips', label: 'My Payslips', exact: false },
  { href: '/payroll/settings', label: 'Settings', exact: false },
] as const;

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
  const pathname = usePathname();

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <div className={styles.brandGroup}>
            <Link href="/portal" className={styles.portalBack}>
              ‹ All Tools
            </Link>
            <Link href="/payroll" className={styles.brand}>
              PRIME STALLION
              <span className={styles.brandSub}>Payroll &amp; Attendance</span>
            </Link>
          </div>

          <nav className={styles.nav} aria-label="Payroll and Attendance navigation">
            {NAV_ITEMS.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`${styles.navLink} ${active ? styles.navLinkActive : ''}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className={styles.userBar}>
            <div className={styles.userMeta}>
              <strong>{fullName}</strong>
              <span className={styles.rolePill}>
                {role}
                {mfaEnrolled ? ' · 2FA' : ''}
              </span>
            </div>
            <form action={logoutAction}>
              <button type="submit" className={styles.signOutBtn}>
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className={styles.main}>{children}</main>
    </div>
  );
}
