'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { company, navigation, services } from '@/content/site';

function Brand({ eager = false }: { eager?: boolean }) {
  return (
    <Link href="/" className="brand" aria-label="Prime Stallion home">
      <Image
        src="/brand/prime-stallion.png"
        alt=""
        width={400}
        height={136}
        loading={eager ? 'eager' : 'lazy'}
      />
    </Link>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const isCurrent = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="site-header">
      <div className="wrap header-row">
        <Brand eager />
        <nav className="desktop-nav" aria-label="Main navigation">
          {navigation.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={isCurrent(href) ? 'page' : undefined}
              className={isCurrent(href) ? 'nav-active' : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="header-actions">
          <Link className="button primary header-cta" href="/contact">
            Discuss Your Project <span aria-hidden="true">↗</span>
          </Link>
          <button
            type="button"
            className="mobile-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-panel"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span>Menu</span>
            <span className="mobile-menu-icon" aria-hidden="true">
              {menuOpen ? '−' : '+'}
            </span>
          </button>
        </div>
      </div>
      {menuOpen && (
        <div id="mobile-nav-panel" className="mobile-drawer">
          <div className="wrap mobile-drawer-inner">
            <nav aria-label="Mobile navigation">
              {[{ href: '/', label: 'Home' }, ...navigation].map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={isCurrent(href) ? 'page' : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  <span>{label}</span>
                  <span aria-hidden="true">→</span>
                </Link>
              ))}
            </nav>
            <div className="mobile-drawer-footer">
              <Link
                className="button primary"
                href="/contact"
                onClick={() => setMenuOpen(false)}
              >
                Discuss Your Project <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          <div className="footer-brand">
            <Brand />
            <p className="footer-company">{company.name}</p>
            <p className="footer-tagline">{company.tagline}</p>
            <p className="footer-origin">
              Rooted in {company.headquarters} since {company.founded}.
            </p>
          </div>
          <div className="footer-col">
            <p className="footer-heading">Navigation</p>
            <nav aria-label="Footer navigation" className="footer-links">
              <Link href="/">Home</Link>
              {navigation.map(({ href, label }) => (
                <Link key={href} href={href}>
                  {label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="footer-col">
            <p className="footer-heading">Disciplines</p>
            <ul className="footer-links" role="list">
              {services.map((service) => (
                <li key={service.id}>
                  <Link href={`/services#${service.id}`}>{service.name}</Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="footer-col">
            <p className="footer-heading">Connect & Areas</p>
            <p className="footer-regions">{company.regions.join(' · ')}</p>
            <div className="footer-social">
              <a className="button primary footer-btn" href={company.messenger} target="_blank" rel="noreferrer">
                Message on Messenger <span aria-hidden="true">↗</span>
              </a>
              <a className="text-link" href={company.facebook} target="_blank" rel="noreferrer">
                Visit Facebook Page <span aria-hidden="true">↗</span>
              </a>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <p>© {new Date().getFullYear()} {company.name}</p>
          <p className="footer-mono">SEE HOW WE BUILD · {company.headquarters.toUpperCase()}</p>
        </div>
      </div>
    </footer>
  );
}
