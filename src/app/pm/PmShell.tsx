'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logoutAction } from '@/app/login/actions';
import type { UserProfile } from '@/domain/cashflow';
import styles from '@/app/estimates/estimates.module.css';
import pmStyles from './pm.module.css';

export function PmShell({
  profile,
  mfaEnrolled,
  children,
}: {
  profile: UserProfile;
  mfaEnrolled: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const match = /^\/pm\/([0-9a-f-]{36})(?:\/|$)/i.exec(pathname);
  const activeProjectId = match?.[1] ?? null;

  const topNav = activeProjectId
    ? [
        { href: '/pm', label: 'Portfolio' },
        { href: `/pm/${activeProjectId}/schedule`, label: 'Schedule' },
        { href: `/pm/${activeProjectId}/diary`, label: 'Site diary' },
        { href: `/pm/${activeProjectId}/commercial`, label: 'Commercial' },
        { href: `/pm/${activeProjectId}/reports`, label: 'Reports' },
      ]
    : [
        { href: '/pm', label: 'Portfolio' },
        { href: '/pm/new', label: '+ New project' },
      ];

  const subNav = activeProjectId
    ? [
        { href: `/pm/${activeProjectId}`, label: 'Overview', exact: true },
        { href: `/pm/${activeProjectId}/schedule`, label: 'Schedule & Gantt' },
        { href: `/pm/${activeProjectId}/diary`, label: 'Site Diary' },
        { href: `/pm/${activeProjectId}/issues`, label: 'Issues & Materials' },
        { href: `/pm/${activeProjectId}/commercial`, label: 'Commercial & Billing' },
        { href: `/pm/${activeProjectId}/files`, label: 'Drawings & Files' },
        { href: `/pm/${activeProjectId}/reports`, label: 'Client Reports' },
        { href: `/pm/${activeProjectId}/turnover`, label: 'Turnover & Warranty' },
      ]
    : [];

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <div className={styles.brandGroup}>
            <Link href="/portal" className={styles.topBtn} title="Back to All Prime Stallion Tools">
              ‹ All Tools
            </Link>
            <Link href="/pm" className={styles.portalBrand}>
              <span>PRIME STALLION</span>
              <span className={styles.brandDivider} aria-hidden="true" />
              <span className={styles.brandSub}>Projects</span>
            </Link>
          </div>

          <nav className={styles.navTabs} aria-label="Project management navigation">
            {topNav.map((item) => {
              const active =
                item.href === '/pm' ? pathname === '/pm' : pathname.startsWith(item.href);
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

      <main className={styles.content}>
        {subNav.length > 0 && (
          <nav className={pmStyles.subNav} aria-label="Project workspace sections">
            {subNav.map((s) => {
              const active = s.exact ? pathname === s.href : pathname.startsWith(s.href);
              return (
                <Link
                  key={s.href}
                  href={s.href}
                  className={`${pmStyles.subNavLink} ${active ? pmStyles.subNavLinkActive : ''}`}
                >
                  {s.label}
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
