'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logoutAction } from '@/app/login/actions';
import type { UserProfile } from '@/domain/cashflow';
import styles from './estimates.module.css';

const baseNav = [
  { href: '/estimates', label: 'Dashboard' },
  { href: '/estimates/new', label: 'Calculator' },
  { href: '/estimates/settings/rates', label: 'Rate Library' },
] as const;

export function EstimatesShell({
  profile,
  mfaEnrolled,
  children,
}: {
  profile: UserProfile;
  mfaEnrolled: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <div className={styles.brandGroup}>
            <Link
              href="/portal"
              className={styles.topBtn}
              title="Back to All Prime Stallion Tools"
            >
              ‹ All Tools
            </Link>
            <Link href="/estimates" className={styles.portalBrand}>
              <span>PRIME STALLION</span>
              <span className={styles.brandDivider} aria-hidden="true" />
              <span className={styles.brandSub}>Cost Estimator</span>
            </Link>
          </div>

          <nav className={styles.navTabs} aria-label="Cost estimator navigation">
            {baseNav.map((item) => {
              const active =
                item.href === '/estimates'
                  ? pathname === '/estimates'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`${styles.navLink} ${active ? styles.navLinkActive : ''}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className={styles.userBar}>
            <div className={styles.userMeta}>
              <strong>{profile.full_name}</strong>
              <span className={styles.rolePill}>
                {profile.role}
                {mfaEnrolled ? ' · 2FA' : ''}
              </span>
            </div>
            <form action={logoutAction}>
              <button type="submit" className={styles.topBtn}>
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className={styles.content}>{children}</main>
    </div>
  );
}
