'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logoutAction } from '@/app/login/actions';
import type { UserProfile } from '@/domain/cashflow';
import styles from './cashflow.module.css';

const baseNav = [
  { href: '/cashflow', label: 'Overview' },
  { href: '/cashflow/transactions', label: 'Transactions' },
  { href: '/cashflow/receipts', label: 'Receipts' },
  { href: '/cashflow/projects', label: 'Projects' },
  { href: '/cashflow/accounts', label: 'Accounts' },
  { href: '/cashflow/reports', label: 'Reports' },
  { href: '/cashflow/security', label: 'Security' },
] as const;

export function CashflowShell({
  profile,
  mfaEnrolled,
  children,
}: {
  profile: UserProfile;
  mfaEnrolled: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const items =
    profile.role === 'admin'
      ? [...baseNav, { href: '/cashflow/admin', label: 'Admin' }]
      : baseNav;

  return (
    <div className={styles.portal}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Link
              href="/portal"
              className={styles.signOutBtn}
              title="Back to All Prime Stallion Tools"
              style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              ‹ All Tools
            </Link>
            <Link href="/cashflow" className={styles.portalBrand}>
              <span>PRIME STALLION</span>
              <span className={styles.portalBrandDivider} aria-hidden="true" />
              <span className={styles.portalBrandSub}>Cash Flow</span>
            </Link>
          </div>

          <nav className={styles.navTabs} aria-label="Cash flow navigation">
            {items.map((item) => {
              const active =
                item.href === '/cashflow'
                  ? pathname === '/cashflow'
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
              <button type="submit" className={styles.signOutBtn}>
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className={styles.content}>{children}</div>
    </div>
  );
}
