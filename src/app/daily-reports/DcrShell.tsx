'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logoutAction } from '@/app/login/actions';
import type { UserRole } from '@/domain/cashflow';
import styles from '@/app/estimates/estimates.module.css';

const NAV_ITEMS = [
  { href: '/daily-reports', label: 'Inbox', exact: true },
  { href: '/daily-reports/new', label: 'New Shift', exact: false },
  { href: '/daily-reports/review', label: 'Review Queue', exact: false },
  { href: '/daily-reports/photos', label: 'Photo Log', exact: false },
  { href: '/daily-reports/exports', label: 'Exports & Client', exact: false },
] as const;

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
  const pathname = usePathname();

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <div className={styles.brandGroup}>
            <Link href="/portal" className={styles.portalBack}>
              ‹ All Tools
            </Link>
            <Link href="/daily-reports" className={styles.brand}>
              PRIME STALLION
              <span className={styles.brandSub}>Daily Reports</span>
            </Link>
          </div>

          <nav className={styles.nav} aria-label="Daily Construction Reports navigation">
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
