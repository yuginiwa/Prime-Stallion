'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { logoutAction } from '@/app/login/actions';
import type { UserRole } from '@/domain/cashflow';
import {
  PORTAL_ARTWORK,
  PORTAL_ICON_PATHS,
  type PortalArtworkKey,
  type PortalIconKey,
} from './portal-artwork';
import styles from './portal.module.css';

export type PortalToolGroup = 0 | 1 | 2; // 0 = All tools, 1 = Account & governance, 2 = Planned

export type PortalToolItem = {
  id: string;
  name: string;
  shortName: string;
  desc: string;
  stat: string;
  href: string | null;
  group: PortalToolGroup;
  icon: PortalIconKey;
  toneClass: string;
  art: PortalArtworkKey | null;
  keywords: string;
};

const DEFAULT_PINS = ['cash', 'projects', 'estimate'];
const PINS_KEY = 'ps-portal:pins';
const LAYOUT_KEY = 'ps-portal:layout';
const PREF_EVENT = 'ps-portal-pref-change';

function subscribePrefs(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(PREF_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(PREF_EVENT, callback);
  };
}

function getPinsSnapshot(): string {
  try {
    return window.localStorage.getItem(PINS_KEY) ?? '';
  } catch {
    return '';
  }
}

function getLayoutSnapshot(): 'list' | 'grid' {
  try {
    return window.localStorage.getItem(LAYOUT_KEY) === 'grid' ? 'grid' : 'list';
  } catch {
    return 'list';
  }
}

function writePins(ids: string[]) {
  try {
    window.localStorage.setItem(PINS_KEY, JSON.stringify(ids));
    window.dispatchEvent(new Event(PREF_EVENT));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function writeLayout(layout: 'list' | 'grid') {
  try {
    window.localStorage.setItem(LAYOUT_KEY, layout);
    window.dispatchEvent(new Event(PREF_EVENT));
  } catch {
    // Ignore storage quota or private-mode errors
  }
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

function PortalIcon({
  name,
  className,
}: {
  name: PortalIconKey;
  className?: string;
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
      width={20}
      height={20}
    >
      <path d={PORTAL_ICON_PATHS[name]} />
    </svg>
  );
}

const TABS: Array<{ group: PortalToolGroup; label: string; mobileLabel?: string }> = [
  { group: 0, label: 'All tools' },
  { group: 1, label: 'Account & governance', mobileLabel: 'Settings' },
  { group: 2, label: 'Planned' },
];

export function PortalWorkspaceClient({
  fullName,
  role,
  mfaEnrolled,
  tools,
}: {
  fullName: string;
  role: UserRole;
  mfaEnrolled: boolean;
  tools: PortalToolItem[];
}) {
  const router = useRouter();
  const [group, setGroup] = useState<PortalToolGroup>(0);
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Pin modal state
  const [pinDraft, setPinDraft] = useState<string[]>([]);
  const [swapCandidateId, setSwapCandidateId] = useState<string | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const accountWrapRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const rawPins = useSyncExternalStore(subscribePrefs, getPinsSnapshot, () => '');
  const layout = useSyncExternalStore(subscribePrefs, getLayoutSnapshot, () => 'list');

  const pinnableIds = new Set(tools.filter((t) => t.group !== 2).map((t) => t.id));
  const pins: string[] = (() => {
    if (!rawPins) {
      return DEFAULT_PINS.filter((id) => pinnableIds.has(id));
    }
    try {
      const parsed = JSON.parse(rawPins);
      if (Array.isArray(parsed)) {
        return parsed.filter((id): id is string => typeof id === 'string' && pinnableIds.has(id)).slice(0, 3);
      }
    } catch {
      // Fallback to default pins
    }
    return DEFAULT_PINS.filter((id) => pinnableIds.has(id));
  })();

  const findTool = (id: string) => tools.find((t) => t.id === id);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 2300);
  };

  const normalizedQuery = query.toLowerCase().trim();
  const visibleTools = tools.filter((t) => {
    if (!normalizedQuery) return t.group === group;
    const haystack = `${t.name} ${t.shortName} ${t.desc} ${t.keywords}`.toLowerCase();
    return normalizedQuery.split(/\s+/).every((part) => haystack.includes(part));
  });

  const openEditPins = (candidateId: string | null = null) => {
    setMenuOpen(false);
    setPinDraft([...pins]);
    setSwapCandidateId(candidateId);
    dialogRef.current?.showModal();
  };

  const closeEditPins = () => {
    dialogRef.current?.close();
    setSwapCandidateId(null);
  };

  const handleTogglePinInline = (toolId: string) => {
    if (pins.includes(toolId)) {
      const next = pins.filter((id) => id !== toolId);
      writePins(next);
      showToast('Pin removed');
      return;
    }
    if (pins.length >= 3) {
      openEditPins(toolId);
      return;
    }
    writePins([...pins, toolId]);
    showToast('Pinned to tools');
  };

  const handleDraftCheckbox = (toolId: string, checked: boolean) => {
    if (checked) {
      if (pinDraft.length >= 3) return;
      setPinDraft([...pinDraft, toolId]);
      return;
    }
    let next = pinDraft.filter((id) => id !== toolId);
    if (swapCandidateId && !next.includes(swapCandidateId)) {
      next = [...next, swapCandidateId];
      setSwapCandidateId(null);
    }
    setPinDraft(next);
  };

  const handleSavePins = () => {
    writePins(pinDraft.slice(0, 3));
    closeEditPins();
    showToast('Pinned tools updated');
  };

  // Global keyboard shortcuts (Ctrl/Cmd+K, Escape) & outside click for account menu
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (dialogRef.current?.open) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.key === 'Escape') {
        if (menuOpen) {
          setMenuOpen(false);
        } else if (query) {
          setQuery('');
          searchRef.current?.blur();
        }
      }
    };

    const onClickOutside = (e: MouseEvent) => {
      if (accountWrapRef.current && !accountWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [menuOpen, query]);

  const swapCandidateTool = swapCandidateId ? findTool(swapCandidateId) : null;
  const initials = getInitials(fullName);

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={`${styles.wrap} ${styles.head}`}>
          <button
            type="button"
            className={styles.brand}
            aria-label="Prime Stallion workspace home"
            onClick={() => {
              setGroup(0);
              setQuery('');
            }}
          >
            <i className={styles.horse} aria-hidden="true" />
            <span>PRIME STALLION</span>
          </button>
          <span className={styles.brandtag}>Workspace</span>
          <div className={styles.fill} />

          <div ref={accountWrapRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className={styles.accountBtn}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((o) => !o)}
            >
              <b className={styles.avatar}>{initials}</b>
              <span className={styles.accountText}>
                {fullName}
                <small>
                  {role}
                  {mfaEnrolled ? ' · 2FA' : ''}
                </small>
              </span>
              <span className={styles.accountChevron}>
                <PortalIcon name="down" />
              </span>
            </button>

            {menuOpen && (
              <div className={styles.popup} role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className={styles.popupItem}
                  onClick={() => openEditPins(null)}
                >
                  <PortalIcon name="pin" />
                  <span>Edit pins</span>
                </button>
                <Link
                  href="/cashflow/security"
                  role="menuitem"
                  className={styles.popupItem}
                  onClick={() => setMenuOpen(false)}
                >
                  <PortalIcon name="shield" />
                  <span>Security &amp; 2FA</span>
                </Link>
                <form action={logoutAction}>
                  <button type="submit" role="menuitem" className={styles.popupItem}>
                    <PortalIcon name="exit" />
                    <span>Sign out</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className={`${styles.wrap} ${styles.main}`}>
        <div className={styles.headline}>
          <h1>Internal tools</h1>
          <div className={styles.search}>
            <PortalIcon name="search" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const firstLive = visibleTools.find((t) => t.href);
                  if (firstLive?.href) {
                    router.push(firstLive.href);
                  }
                }
              }}
              placeholder="Search tools and settings"
              aria-label="Search tools and settings"
              autoComplete="off"
            />
            {!query && <kbd className={styles.kbd}>Ctrl K</kbd>}
          </div>
        </div>

        {/* Pinned Dark Luxury Quick Cards */}
        {!normalizedQuery && group === 0 && pins.length > 0 && (
          <section aria-label="Pinned tools">
            <div className={styles.cap}>
              <h2>Pinned tools</h2>
              <button
                type="button"
                className={styles.shrt}
                onClick={() => openEditPins(null)}
              >
                <PortalIcon name="edit" />
                <span>Edit pins</span>
              </button>
            </div>
            <div className={styles.pinned}>
              {pins.map((id) => {
                const t = findTool(id);
                if (!t || !t.href) return null;
                const artUri = t.art ? PORTAL_ARTWORK[t.art] : PORTAL_ARTWORK.build;
                return (
                  <Link
                    key={t.id}
                    href={t.href}
                    className={styles.quick}
                    aria-label={`Open ${t.name}`}
                  >
                    <span
                      aria-hidden="true"
                      className={styles.quickArt}
                      style={{ backgroundImage: `url("${artUri}")` }}
                    />
                    <PortalIcon name={t.icon} className={styles.quickIcon} />
                    <b>{t.shortName}</b>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Section Tabs & List / Grid View Switcher */}
        <div className={styles.bar}>
          <nav className={styles.nav} aria-label="Directory sections">
            {normalizedQuery ? (
              <>
                <b>
                  {visibleTools.length} result{visibleTools.length === 1 ? '' : 's'}
                </b>
                <button
                  type="button"
                  className={styles.shrt}
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}
                >
                  Clear search
                </button>
              </>
            ) : (
              TABS.map((tab) => {
                const count = tools.filter((t) => t.group === tab.group).length;
                const isActive = group === tab.group;
                return (
                  <button
                    key={tab.group}
                    type="button"
                    className={`${styles.tab} ${isActive ? styles.tabActive : ''}`}
                    aria-pressed={isActive}
                    onClick={() => setGroup(tab.group)}
                  >
                    {tab.mobileLabel ? (
                      <>
                        <span className={styles.fullLabel}>{tab.label}</span>
                        <span className={styles.mobileLabel}>{tab.mobileLabel}</span>
                      </>
                    ) : (
                      tab.label
                    )}
                    <span className={styles.num}>{count}</span>
                  </button>
                );
              })
            )}
          </nav>

          <div className={styles.views} role="group" aria-label="Display options">
            {(['list', 'grid'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className={`${styles.iconbtn} ${layout === mode ? styles.iconbtnActive : ''}`}
                aria-label={`${mode} view`}
                title={`${mode} view`}
                aria-pressed={layout === mode}
                onClick={() => writeLayout(mode)}
              >
                <PortalIcon name={mode} />
              </button>
            ))}
          </div>
        </div>

        {/* Directory List or Grid */}
        <section
          aria-label="Directory results"
          className={
            visibleTools.length > 0 ? (layout === 'grid' ? styles.grid : styles.table) : undefined
          }
        >
          {visibleTools.length === 0 ? (
            <div className={styles.panel}>
              <h2>No matching tools</h2>
              <p>Try &ldquo;stock&rdquo;, &ldquo;quote&rdquo;, &ldquo;payroll&rdquo;, or &ldquo;warranty&rdquo;.</p>
              <button
                type="button"
                className={styles.button}
                onClick={() => {
                  setGroup(0);
                  setQuery('');
                  searchRef.current?.focus();
                }}
              >
                Show all tools
              </button>
            </div>
          ) : (
            visibleTools.map((t) => {
              const pinned = pins.includes(t.id);
              const isPlanned = t.group === 2 || !t.href;
              const toneStyle =
                t.toneClass && t.toneClass in styles
                  ? styles[t.toneClass as keyof typeof styles]
                  : '';

              return (
                <article key={t.id} className={styles.row}>
                  <span className={`${styles.tile} ${toneStyle}`}>
                    <PortalIcon name={t.icon} />
                  </span>
                  <div className={styles.info}>
                    {isPlanned ? (
                      <b className={styles.name}>{t.name}</b>
                    ) : (
                      <Link href={t.href!} className={`${styles.hit} ${styles.name}`}>
                        {t.name}
                      </Link>
                    )}
                    <span className={styles.desc}>{t.desc}</span>
                  </div>
                  <span className={isPlanned ? styles.phase : styles.stat}>{t.stat}</span>
                  {!isPlanned && (
                    <button
                      type="button"
                      className={`${styles.pinit} ${pinned ? styles.pinitActive : ''}`}
                      aria-pressed={pinned}
                      aria-label={pinned ? `Unpin ${t.name}` : `Pin ${t.name}`}
                      title={pinned ? 'Unpin' : 'Pin to top'}
                      onClick={() => handleTogglePinInline(t.id)}
                    >
                      <PortalIcon name="pin" />
                    </button>
                  )}
                </article>
              );
            })
          )}
        </section>
      </main>

      <div className={styles.srOnly} role="status" aria-live="polite">
        {visibleTools.length} results
      </div>

      {toastMsg && (
        <div className={styles.toast} role="status">
          {toastMsg}
        </div>
      )}

      {/* Edit Pins Dialog */}
      <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="edit-pins-title">
        <div className={styles.dialogtop}>
          <h2 id="edit-pins-title">Pinned tools</h2>
          <button
            type="button"
            className={styles.iconbtn}
            aria-label="Close"
            onClick={closeEditPins}
          >
            <PortalIcon name="close" />
          </button>
        </div>
        <p className={styles.dialogSub}>
          {swapCandidateTool
            ? `Uncheck one to make space for ${swapCandidateTool.name}. `
            : ''}
          Choose up to three tools for quick access.
        </p>

        <div className={styles.pinList}>
          {tools
            .filter((t) => t.group !== 2)
            .map((t) => {
              const checked = pinDraft.includes(t.id);
              const disabled = !checked && pinDraft.length >= 3;
              return (
                <label
                  key={t.id}
                  className={`${styles.choice} ${checked ? styles.choiceChecked : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={(e) => handleDraftCheckbox(t.id, e.target.checked)}
                  />
                  <span>{t.name}</span>
                </label>
              );
            })}
        </div>

        <button
          type="button"
          className={`${styles.button} ${styles.wide}`}
          disabled={Boolean(swapCandidateId)}
          onClick={handleSavePins}
        >
          Save pins ({pinDraft.length}/3)
        </button>
      </dialog>
    </div>
  );
}
