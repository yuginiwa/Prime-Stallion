'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { logoutAction } from '@/app/login/actions';
import {
  PORTAL_ICON_PATHS,
  type PortalIconKey,
} from '@/app/portal/portal-artwork';
import type { UserRole } from '@/domain/cashflow';
import styles from './workspace-shell.module.css';

export type WorkspaceNavItem = {
  href: string;
  label: string;
  exact?: boolean;
  matchPrefix?: string;
};

type QuickToolEntry = {
  id: string;
  name: string;
  desc: string;
  href: string;
  icon: PortalIconKey;
  bg: string;
  fg: string;
};

const QUICK_TOOLS: QuickToolEntry[] = [
  { id: 'cash', name: 'Cash Flow Monitoring', desc: 'Accounts, receipts & forecasts', href: '/cashflow', icon: 'cash', bg: '#e5f3eb', fg: '#237357' },
  { id: 'estimate', name: 'Construction Cost Estimator', desc: 'Build costs by area or budget', href: '/estimates', icon: 'estimate', bg: '#fdf0d4', fg: '#956006' },
  { id: 'quote', name: 'Quotation Generator', desc: 'Client proposals & milestones', href: '/quotations', icon: 'quote', bg: '#eaeeff', fg: '#4c64ae' },
  { id: 'projects', name: 'Project Management', desc: 'Schedules, site diaries & milestones', href: '/pm', icon: 'projects', bg: '#fcece0', fg: '#a35623' },
  { id: 'boq', name: 'BOQ & BOM Generator', desc: 'Takeoff, quantities & materials', href: '/quantities', icon: 'boq', bg: '#f1eafb', fg: '#7651a5' },
  { id: 'proc', name: 'Procurement Management', desc: 'RFQs, purchase orders & receiving', href: '/procurement', icon: 'proc', bg: '#e1f2f3', fg: '#186e7e' },
  { id: 'inventory', name: 'Inventory Management', desc: 'Stock balances, tools & transfers', href: '/inventory', icon: 'inventory', bg: '#ecf0f4', fg: '#54667e' },
  { id: 'payroll', name: 'Payroll & Attendance', desc: 'Crew attendance, wages & pay runs', href: '/payroll', icon: 'payroll', bg: '#e4f4ef', fg: '#1f6e5c' },
  { id: 'daily', name: 'Daily Construction Reports', desc: 'Shift logs, claims & client updates', href: '/daily-reports', icon: 'daily', bg: '#f9efdd', fg: '#8b5e1a' },
  { id: 'aftersales', name: 'Warranty & After-Sales', desc: 'Turnover, warranties & service visits', href: '/after-sales', icon: 'aftersales', bg: '#fcede7', fg: '#9c4a32' },
  { id: 'clientportal', name: 'Client Portal', desc: 'Homeowner updates & service requests', href: '/client', icon: 'clientportal', bg: '#e6f0fb', fg: '#2d588a' },
  { id: 'calendar', name: 'Company Calendar', desc: 'Meetings, oculars, trainings & deadlines', href: '/calendar', icon: 'calendar', bg: '#f1eafb', fg: '#6b429c' },
];

function WsIcon({
  name,
  className,
  size = 18,
}: {
  name: PortalIconKey;
  className?: string;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      width={size}
      height={size}
    >
      <path d={PORTAL_ICON_PATHS[name]} />
    </svg>
  );
}

function getInitials(fullName: string): string {
  const cleaned = fullName
    .replace(/^(engr\.?|arch\.?|mr\.?|ms\.?|mrs\.?|dr\.?)\s+/i, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return 'PS';
}

export function WorkspaceShell({
  toolName,
  toolHref,
  toolIcon,
  navItems,
  subNavItems = [],
  navLabel,
  subNavLabel = 'Workspace sections',
  fullName,
  role,
  mfaEnrolled = false,
  roleLabel,
  showStaffSwitcher = true,
  children,
}: {
  toolName: string;
  toolHref: string;
  toolIcon: PortalIconKey;
  navItems: readonly WorkspaceNavItem[];
  subNavItems?: readonly WorkspaceNavItem[];
  navLabel: string;
  subNavLabel?: string;
  fullName: string;
  role: UserRole;
  mfaEnrolled?: boolean;
  roleLabel?: string;
  showStaffSwitcher?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switcherQuery, setSwitcherQuery] = useState('');
  const [accountOpen, setAccountOpen] = useState(false);

  const switcherRef = useRef<HTMLDivElement>(null);
  const switcherInputRef = useRef<HTMLInputElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  const initials = getInitials(fullName);
  const effectiveRoleLabel = roleLabel ?? `${role}${mfaEnrolled ? ' · 2FA' : ''}`;

  const q = switcherQuery.trim().toLowerCase();
  const filteredTools = q
    ? QUICK_TOOLS.filter((t) =>
        `${t.name} ${t.desc}`.toLowerCase().includes(q),
      )
    : QUICK_TOOLS;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showStaffSwitcher && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAccountOpen(false);
        setSwitcherOpen(true);
        requestAnimationFrame(() => switcherInputRef.current?.focus());
      } else if (e.key === 'Escape') {
        setSwitcherOpen(false);
        setAccountOpen(false);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (switcherRef.current && !switcherRef.current.contains(target)) {
        setSwitcherOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(target)) {
        setAccountOpen(false);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [showStaffSwitcher]);

  const isNavActive = (item: WorkspaceNavItem) => {
    if (item.exact) return pathname === item.href;
    if (item.matchPrefix) {
      return pathname === item.href || pathname.startsWith(item.matchPrefix);
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  return (
    <div className={styles.shell}>
      {/* Tier 1: Dark Luxury Prime Stallion Header */}
      <header className={styles.topbar}>
        <div className={`${styles.wrap} ${styles.topbarInner}`}>
          <div className={styles.brandGroup}>
            <Link
              href={showStaffSwitcher ? '/portal' : toolHref}
              className={styles.brandLink}
              title={showStaffSwitcher ? 'Back to All Prime Stallion Tools' : toolName}
            >
              <i className={styles.horse} aria-hidden="true" />
              <span className={styles.brandName}>PRIME STALLION</span>
            </Link>
            <span className={styles.divider} aria-hidden="true" />
            <Link href={toolHref} className={styles.toolTag}>
              <WsIcon name={toolIcon} className={styles.toolTagIcon} size={17} />
              <span>{toolName}</span>
            </Link>
          </div>

          <div className={styles.spacer} />

          {/* Quick Tool Switcher (Staff tools only) */}
          {showStaffSwitcher && (
            <div ref={switcherRef} className={styles.switcherWrap}>
              <button
                type="button"
                className={styles.switcherBtn}
                aria-expanded={switcherOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setAccountOpen(false);
                  setSwitcherOpen((open) => {
                    const next = !open;
                    if (next) {
                      setSwitcherQuery('');
                      requestAnimationFrame(() => switcherInputRef.current?.focus());
                    }
                    return next;
                  });
                }}
              >
                <WsIcon name="grid" size={15} />
                <span className={styles.switcherLabel}>All tools</span>
                <kbd className={styles.switcherKbd}>Ctrl K</kbd>
              </button>

              {switcherOpen && (
                <div className={styles.switcherPopup} role="menu" aria-label="Switch Prime Stallion tool">
                  <div className={styles.switcherSearchBox}>
                    <WsIcon name="search" size={16} />
                    <input
                      ref={switcherInputRef}
                      type="search"
                      value={switcherQuery}
                      onChange={(e) => setSwitcherQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && filteredTools[0]) {
                          setSwitcherOpen(false);
                          router.push(filteredTools[0].href);
                        }
                      }}
                      placeholder="Jump to any tool…"
                      aria-label="Jump to any tool"
                    />
                  </div>

                  <div className={styles.switcherList}>
                    {filteredTools.length === 0 ? (
                      <div style={{ padding: '14px', textAlign: 'center', fontSize: '0.84rem', color: '#626562' }}>
                        No matching tool
                      </div>
                    ) : (
                      filteredTools.map((t) => {
                        const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
                        return (
                          <Link
                            key={t.id}
                            href={t.href}
                            role="menuitem"
                            className={`${styles.switcherItem} ${active ? styles.switcherItemActive : ''}`}
                            onClick={() => setSwitcherOpen(false)}
                          >
                            <span
                              className={styles.switcherIcon}
                              style={{ background: t.bg, color: t.fg }}
                            >
                              <WsIcon name={t.icon} size={16} />
                            </span>
                            <span className={styles.switcherItemText}>
                              <strong>{t.name}</strong>
                              <small>{t.desc}</small>
                            </span>
                          </Link>
                        );
                      })
                    )}
                  </div>

                  <div className={styles.switcherFoot}>
                    <Link
                      href="/portal"
                      className={styles.switcherFootLink}
                      onClick={() => setSwitcherOpen(false)}
                    >
                      ‹ Open Internal Tools Home
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Account Avatar & Menu */}
          <div ref={accountRef} className={styles.accountWrap}>
            <button
              type="button"
              className={styles.accountBtn}
              aria-expanded={accountOpen}
              aria-haspopup="menu"
              onClick={() => {
                setSwitcherOpen(false);
                setAccountOpen((o) => !o);
              }}
            >
              <b className={styles.avatar}>{initials}</b>
              <span className={styles.accountMeta}>
                <strong>{fullName}</strong>
                <small>{effectiveRoleLabel}</small>
              </span>
              <span className={styles.accountChevron}>
                <WsIcon name="down" size={16} />
              </span>
            </button>

            {accountOpen && (
              <div className={styles.accountPopup} role="menu">
                {showStaffSwitcher && (
                  <>
                    <Link
                      href="/portal"
                      role="menuitem"
                      className={styles.popupItem}
                      onClick={() => setAccountOpen(false)}
                    >
                      <WsIcon name="grid" size={16} />
                      <span>Internal tools home</span>
                    </Link>
                    <Link
                      href="/me/payslips"
                      role="menuitem"
                      className={styles.popupItem}
                      onClick={() => setAccountOpen(false)}
                    >
                      <WsIcon name="payroll" size={16} />
                      <span>My payslips &amp; time</span>
                    </Link>
                    <Link
                      href="/cashflow/security"
                      role="menuitem"
                      className={styles.popupItem}
                      onClick={() => setAccountOpen(false)}
                    >
                      <WsIcon name="shield" size={16} />
                      <span>Security &amp; 2FA</span>
                    </Link>
                  </>
                )}
                <form action={logoutAction}>
                  <button type="submit" role="menuitem" className={styles.popupItem}>
                    <WsIcon name="exit" size={16} />
                    <span>Sign out</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Tier 2: Crisp White Module Tab Navigation */}
      {navItems.length > 0 && (
        <nav className={styles.navBar} aria-label={navLabel}>
          <div className={`${styles.wrap} ${styles.navScroll}`}>
            {navItems.map((item) => {
              const active = isNavActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`${styles.navTab} ${active ? styles.navTabActive : ''}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {/* Main Content Container */}
      <main className={`${styles.wrap} ${styles.content}`}>
        {subNavItems.length > 0 && (
          <nav className={styles.subNavBar} aria-label={subNavLabel}>
            {subNavItems.map((sub) => {
              const active = isNavActive(sub);
              return (
                <Link
                  key={sub.href}
                  href={sub.href}
                  aria-current={active ? 'page' : undefined}
                  className={`${styles.subNavPill} ${active ? styles.subNavPillActive : ''}`}
                >
                  {sub.label}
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
