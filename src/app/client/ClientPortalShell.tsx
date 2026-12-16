'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logoutAction } from '@/app/login/actions';
import type { UserRole } from '@/domain/cashflow';
import styles from '@/app/estimates/estimates.module.css';

export function ClientPortalShell({
  fullName,
  role,
  canViewBilling,
  children,
}: {
  fullName: string;
  role: UserRole;
  canViewBilling: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isStaff = role === 'admin' || role === 'encoder';

  const navItems = [
    { href: '/client', label: 'Home', exact: true },
    { href: '/client/updates', label: 'Updates & Files', exact: false },
    { href: '/client/decisions', label: 'Decisions', exact: false },
    ...(canViewBilling ? [{ href: '/client/billing', label: 'Billing', exact: false }] : []),
    { href: '/client/service/new', label: 'Request Service', exact: false },
  ];

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <div className={styles.brandGroup}>
            {isStaff && (
              <Link href="/portal" className={styles.portalBack}>
                ‹ Staff Tools
              </Link>
            )}
            <Link href="/client" className={styles.brand}>
              PRIME STALLION
              <span className={styles.brandSub}>Client Portal</span>
            </Link>
          </div>

          <nav className={styles.nav} aria-label="Client Portal navigation">
            {navItems.map((item) => {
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
                {isStaff ? `${role} preview` : 'Client'}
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
