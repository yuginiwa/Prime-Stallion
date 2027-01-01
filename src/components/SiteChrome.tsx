'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/Icons';
import { company } from '@/content/site';

const navItems = [
  { href: '/', label: 'Home' },
  { href: '/about', label: 'About' },
  { href: '/services', label: 'Services' },
  { href: '/projects', label: 'Projects' },
  { href: '/contact', label: 'Contact' },
] as const;

function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <Link href="/" className="brand" onClick={onClick}>
      <span className="horse" aria-hidden="true" />
      <span>
        PRIME STALLION
        <small>CONSTRUCTION &amp; DEVELOPMENT INC.</small>
      </span>
    </Link>
  );
}

function isChromelessRoute(pathname: string) {
  return (
    pathname === '/contacts' ||
    pathname === '/login' ||
    pathname === '/portal' ||
    pathname.startsWith('/portal/') ||
    pathname === '/calendar' ||
    pathname.startsWith('/calendar/') ||
    pathname === '/cashflow' ||
    pathname.startsWith('/cashflow/') ||
    pathname === '/estimates' ||
    pathname.startsWith('/estimates/') ||
    pathname === '/quotations' ||
    pathname.startsWith('/quotations/') ||
    pathname === '/pm' ||
    pathname.startsWith('/pm/') ||
    pathname === '/quantities' ||
    pathname.startsWith('/quantities/') ||
    pathname === '/procurement' ||
    pathname.startsWith('/procurement/') ||
    pathname === '/inventory' ||
    pathname.startsWith('/inventory/') ||
    pathname === '/attendance' ||
    pathname.startsWith('/attendance/') ||
    pathname === '/payroll' ||
    pathname.startsWith('/payroll/') ||
    pathname === '/me' ||
    pathname.startsWith('/me/') ||
    pathname === '/daily-reports' ||
    pathname.startsWith('/daily-reports/') ||
    pathname === '/after-sales' ||
    pathname.startsWith('/after-sales/') ||
    pathname === '/service' ||
    pathname.startsWith('/service/') ||
    pathname === '/client' ||
    pathname.startsWith('/client/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);

  const hidden = isChromelessRoute(pathname);
  const isHome = pathname === '/';

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  if (hidden) return null;

  const isCurrent = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  const headerClass = [isHome ? 'home-header' : '', expanded ? 'expanded' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <header id="header" className={headerClass || undefined}>
      <div className="wrap top">
        <Brand onClick={() => setExpanded(false)} />
        <nav id="nav" aria-label="Main navigation">
          {navItems.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={isCurrent(href) ? 'page' : undefined}
              onClick={() => setExpanded(false)}
            >
              {label}
            </Link>
          ))}
        </nav>
        <Link className="btn gold" href="/contact" onClick={() => setExpanded(false)}>
          Start a Project
        </Link>
        <button
          type="button"
          className="toggle"
          aria-controls="nav"
          aria-expanded={expanded}
          aria-label={expanded ? 'Close menu' : 'Open menu'}
          onClick={() => setExpanded((open) => !open)}
        >
          <Icon name={expanded ? 'close' : 'menu'} />
        </button>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const pathname = usePathname();
  if (isChromelessRoute(pathname)) return null;

  return (
    <footer>
      <div className="wrap">
        <div className="foot">
          <Brand />
          <div>
            {navItems.map(({ href, label }) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
          </div>
          <div>
            <a href={company.facebook} target="_blank" rel="noopener noreferrer">
              Facebook
            </a>
            <a href={company.messenger} target="_blank" rel="noopener noreferrer">
              Messenger
            </a>
          </div>
        </div>
        <div className="legal">
          <span>© {new Date().getFullYear()} {company.name}</span>
          <span>Dasmariñas, Cavite · Philippines</span>
        </div>
      </div>
    </footer>
  );
}
