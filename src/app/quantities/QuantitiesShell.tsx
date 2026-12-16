'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logoutAction } from '@/app/login/actions';
import type { UserRole } from '@/domain/cashflow';
import styles from '@/app/estimates/estimates.module.css';
import pmStyles from '@/app/pm/pm.module.css';

const TOP_NAV = [
  { href: '/quantities', label: 'Dashboard' },
  { href: '/quantities/new', label: 'New Takeoff' },
  { href: '/quantities/library', label: 'Rate Library' },
] as const;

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

  const setTabs = activeSetId
    ? [
        { href: `/quantities/${activeSetId}/takeoff`, label: 'Takeoff' },
        { href: `/quantities/${activeSetId}/boq`, label: 'Work costs' },
        { href: `/quantities/${activeSetId}/bom`, label: 'Materials' },
        { href: `/quantities/${activeSetId}/requests`, label: 'Requests' },
        { href: `/quantities/${activeSetId}/review`, label: 'Revisions' },
      ]
    : [];

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <div className={styles.brandGroup}>
            <Link href="/portal" className={styles.portalBack}>
              ‹ All Tools
            </Link>
            <Link href="/quantities" className={styles.brand}>
              PRIME STALLION
              <span className={styles.brandSub}>BOQ &amp; BOM</span>
            </Link>
          </div>

          <nav className={styles.nav} aria-label="BOQ & BOM navigation">
            {TOP_NAV.map((item) => {
              const active =
                item.href === '/quantities'
                  ? pathname === '/quantities'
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

      <main className={styles.main}>
        {setTabs.length > 0 && (
          <nav className={pmStyles.subNav} aria-label="Quantity package sections">
            {setTabs.map((tab) => {
              const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`${pmStyles.subNavLink} ${active ? pmStyles.subNavLinkActive : ''}`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        )}
        {children}
      </main>
    </div>
  );
}
