'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  companyContact,
  formatPhoneHref,
  getFullAddress,
  getTeamContactBySlug,
  teamContacts,
  type TeamContact,
} from '@/content/contacts';
import styles from './contacts.module.css';

export interface ContactProjectCard {
  slug: string;
  title: string;
  location: string;
  year: string;
  status: 'Completed' | 'Ongoing';
  categoryLabel: string;
  summary: string;
  featured: boolean;
  thumb: string;
  alt: string;
}

interface ContactsCardClientProps {
  initialSlug?: string;
  completedProjects: ContactProjectCard[];
  ongoingProjects: ContactProjectCard[];
}

type CardIconName =
  | 'download'
  | 'phone'
  | 'mail'
  | 'messenger'
  | 'facebook'
  | 'qr'
  | 'share'
  | 'copy'
  | 'check'
  | 'pin'
  | 'clock'
  | 'globe'
  | 'arrowLeft'
  | 'arrowRight'
  | 'close'
  | 'userPlus';

function CardIcon({ name, size = 18 }: { name: CardIconName; size?: number }) {
  const paths: Record<CardIconName, React.ReactNode> = {
    download: (
      <>
        <path d="M12 3v12" />
        <path d="m7 10 5 5 5-5" />
        <path d="M5 20h14" />
      </>
    ),
    userPlus: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
        <path d="M18 8v6M15 11h6" />
      </>
    ),
    phone: (
      <path d="M6.6 10.8a15.3 15.3 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.02z" />
    ),
    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 7 9 6 9-6" />
      </>
    ),
    messenger: (
      <path d="M12 3a9 8.5 0 0 0-5.4 15.1L6 21l3.1-1.5A9.3 9.3 0 0 0 12 20a9 8.5 0 0 0 0-17zm-4.5 10.5 3.1-3.3 2.1 1.9 3.8-2.6-3.1 3.4-2.1-1.9z" />
    ),
    facebook: (
      <path d="M14 9h3V6h-3a4 4 0 0 0-4 4v2H7v3h3v6h3v-6h3l.5-3H13v-2a1 1 0 0 1 1-1z" />
    ),
    qr: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <path d="M14 14h3v3h-3zM19 14h2v2h-2zM17 17h4v4h-4zM14 19h2v2h-2z" />
      </>
    ),
    share: (
      <>
        <circle cx="18" cy="5" r="2.5" />
        <circle cx="6" cy="12" r="2.5" />
        <circle cx="18" cy="19" r="2.5" />
        <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
      </>
    ),
    copy: (
      <>
        <rect x="9" y="9" width="11" height="12" rx="2" />
        <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
      </>
    ),
    check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
    pin: (
      <>
        <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    globe: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
      </>
    ),
    arrowLeft: <path d="M15 6l-6 6 6 6" />,
    arrowRight: <path d="M9 6l6 6-6 6" />,
    close: <path d="M6 6l12 12M18 6 6 18" />,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

interface DetailItem {
  id: string;
  label: string;
  value: string;
  icon: CardIconName;
  href?: string;
  external?: boolean;
  copyText?: string;
}

export function ContactsCardClient({
  initialSlug,
  completedProjects,
  ongoingProjects,
}: ContactsCardClientProps) {
  const [activeSlug, setActiveSlug] = useState<string | null>(() => {
    const match = getTeamContactBySlug(initialSlug);
    return match ? match.slug : null;
  });
  const [projectTab, setProjectTab] = useState<'completed' | 'ongoing'>('completed');
  const [showAllCompleted, setShowAllCompleted] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const activeMember: TeamContact | undefined = activeSlug
    ? getTeamContactBySlug(activeSlug)
    : undefined;

  const companyPhone = companyContact.mobile.trim() || companyContact.phone.trim();
  const companyEmail = companyContact.email.trim();
  const fullAddress = getFullAddress(companyContact);

  const vcardHref = activeMember
    ? `/api/contacts/vcard?to=${encodeURIComponent(activeMember.slug)}`
    : '/api/contacts/vcard';

  const cardRelativeUrl = activeMember
    ? `/contacts?to=${encodeURIComponent(activeMember.slug)}`
    : '/contacts';

  useEffect(() => {
    if (!toastMessage) return;
    const id = window.setTimeout(() => setToastMessage(null), 2400);
    return () => window.clearTimeout(id);
  }, [toastMessage]);

  useEffect(() => {
    if (!copiedId) return;
    const id = window.setTimeout(() => setCopiedId(null), 2000);
    return () => window.clearTimeout(id);
  }, [copiedId]);

  useEffect(() => {
    if (!qrOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setQrOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [qrOpen]);

  function selectCard(slug: string | null) {
    setActiveSlug(slug);
    if (typeof window !== 'undefined') {
      const nextUrl = slug ? `/contacts?to=${encodeURIComponent(slug)}` : '/contacts';
      window.history.replaceState(null, '', nextUrl);
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
    }
  }

  async function copyText(id: string, value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setToastMessage(`${label} copied`);
    } catch {
      setToastMessage('Copy failed — long press to copy');
    }
  }

  async function shareCard() {
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${cardRelativeUrl}`
        : cardRelativeUrl;
    const title = activeMember
      ? `${activeMember.name} — ${companyContact.shortName}`
      : companyContact.name;
    const text = activeMember
      ? `${activeMember.name}, ${activeMember.role} at ${companyContact.name}`
      : `${companyContact.name} — ${companyContact.tagline}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url: shareUrl });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }

    await copyText('nfc-link', shareUrl, 'NFC card link');
  }

  const detailItems: DetailItem[] = [];

  if (companyContact.mobile.trim()) {
    detailItems.push({
      id: 'mobile',
      label: 'Mobile',
      value: companyContact.mobile.trim(),
      icon: 'phone',
      href: formatPhoneHref(companyContact.mobile),
      copyText: companyContact.mobile.trim(),
    });
  }

  if (companyContact.phone.trim()) {
    detailItems.push({
      id: 'phone',
      label: 'Office Phone',
      value: companyContact.phone.trim(),
      icon: 'phone',
      href: formatPhoneHref(companyContact.phone),
      copyText: companyContact.phone.trim(),
    });
  }

  if (companyEmail) {
    detailItems.push({
      id: 'email',
      label: 'Email',
      value: companyEmail,
      icon: 'mail',
      href: `mailto:${companyEmail}`,
      copyText: companyEmail,
    });
  }

  detailItems.push(
    {
      id: 'location',
      label: companyContact.streetAddress.trim() ? 'Office Address' : 'Headquarters',
      value: fullAddress,
      icon: 'pin',
      copyText: fullAddress,
    },
    {
      id: 'messenger',
      label: 'Messenger',
      value: 'm.me/61565507044439',
      icon: 'messenger',
      href: companyContact.messenger,
      external: true,
      copyText: companyContact.messenger,
    },
    {
      id: 'facebook',
      label: 'Facebook Page',
      value: 'Prime Stallion Construction',
      icon: 'facebook',
      href: companyContact.facebook,
      external: true,
      copyText: companyContact.facebook,
    },
  );

  if (companyContact.officeHours.trim()) {
    detailItems.push({
      id: 'hours',
      label: 'Office Hours',
      value: companyContact.officeHours.trim(),
      icon: 'clock',
    });
  }

  if (companyContact.website.trim()) {
    detailItems.push({
      id: 'website',
      label: 'Website',
      value: companyContact.website.replace(/^https?:\/\//, ''),
      icon: 'globe',
      href: companyContact.website,
      external: true,
      copyText: companyContact.website,
    });
  }

  function jumpToProjects(tab: 'completed' | 'ongoing') {
    setProjectTab(tab);
    if (typeof document !== 'undefined') {
      const target = document.getElementById('projects-showcase');
      if (target) {
        const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
      }
    }
  }

  const visibleCompleted = showAllCompleted ? completedProjects : completedProjects.slice(0, 4);
  const totalProjects = completedProjects.length + ongoingProjects.length;

  const quickActionCount =
    (companyPhone ? 1 : 0) + (companyEmail ? 1 : 0) + 3; // Messenger, Facebook, Share

  return (
    <div className={styles.page} data-nfc-contacts="true">
      <div className={styles.backdropGrid} aria-hidden="true" />

      <div className={styles.shell}>
        {/* Top bar */}
        <div className={styles.topBar}>
          <Link href="/" className={styles.homeLink}>
            <span className={styles.miniHorse} aria-hidden="true" />
            <span>Prime Stallion</span>
          </Link>
          <div className={styles.topActions}>
            <span className={styles.nfcBadge}>
              <span className={styles.pulseDot} aria-hidden="true" />
              NFC Card
            </span>
          </div>
        </div>

        {/* Featured Digital Business Card */}
        <section className={styles.heroCard} aria-label="Digital business card">
          <div className={styles.heroTop}>
            {activeMember ? (
              <button
                type="button"
                className={styles.backChip}
                onClick={() => selectCard(null)}
              >
                <CardIcon name="arrowLeft" size={14} />
                Company Card
              </button>
            ) : (
              <span className={styles.locationPill}>
                <CardIcon name="pin" size={14} />
                {companyContact.headquarters}
              </span>
            )}
            <span className={styles.locationPill}>Est. {companyContact.founded.replace('August ', '')}</span>
          </div>

          <div className={styles.identity}>
            {activeMember ? (
              <div className={styles.avatarFrame}>
                <img
                  src={activeMember.photo}
                  alt={`Portrait of ${activeMember.name}`}
                  className={styles.avatarImg}
                  width={102}
                  height={102}
                />
              </div>
            ) : (
              <div className={styles.emblemFrame}>
                <img
                  src="/brand/prime-stallion.png"
                  alt="Prime Stallion Construction emblem"
                  className={styles.emblemImg}
                  width={72}
                  height={72}
                />
              </div>
            )}

            <div className={styles.identityText}>
              <span className={styles.eyebrow}>
                {activeMember ? companyContact.shortName : 'Digital Business Card'}
              </span>
              <h1 className={styles.cardTitle}>
                {activeMember ? activeMember.name : companyContact.name}
              </h1>
              <p className={styles.cardSubtitle}>
                {activeMember ? activeMember.role : companyContact.tagline}
              </p>
              <p className={styles.cardSummary}>
                {activeMember ? activeMember.focus : companyContact.summary}
              </p>
            </div>
          </div>

          <div className={styles.primaryCtaRow}>
            <a href={vcardHref} className={styles.saveBtn}>
              <CardIcon name="userPlus" size={19} />
              Save Contact
            </a>
            <button
              type="button"
              className={styles.qrIconBtn}
              aria-label="Show Messenger QR code and NFC link"
              onClick={() => setQrOpen(true)}
            >
              <CardIcon name="qr" size={20} />
            </button>
          </div>
          <p className={styles.saveHint}>
            One-tap .vcf download for iPhone &amp; Android Contacts
          </p>
        </section>

        {/* Quick Actions */}
        <section
          className={`${styles.actionsGrid} ${
            quickActionCount === 4
              ? styles.actionsGridTwo
              : quickActionCount === 5
                ? styles.actionsGridFive
                : ''
          }`}
          aria-label="Quick contact actions"
        >
          {companyPhone ? (
            <a href={formatPhoneHref(companyPhone)} className={styles.actionTile}>
              <span className={styles.actionTileIcon}>
                <CardIcon name="phone" size={20} />
              </span>
              Call
            </a>
          ) : null}

          {companyEmail ? (
            <a href={`mailto:${companyEmail}`} className={styles.actionTile}>
              <span className={styles.actionTileIcon}>
                <CardIcon name="mail" size={20} />
              </span>
              Email
            </a>
          ) : null}

          <a
            href={companyContact.messenger}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.actionTile}
          >
            <span className={styles.actionTileIcon}>
              <CardIcon name="messenger" size={20} />
            </span>
            Messenger
          </a>

          <a
            href={companyContact.facebook}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.actionTile}
          >
            <span className={styles.actionTileIcon}>
              <CardIcon name="facebook" size={20} />
            </span>
            Facebook
          </a>

          <button type="button" className={styles.actionTile} onClick={shareCard}>
            <span className={styles.actionTileIcon}>
              <CardIcon name="share" size={20} />
            </span>
            Share
          </button>
        </section>

        {/* Project Snapshot Strip */}
        <section className={styles.statsStrip} aria-label="Project portfolio summary">
          <button
            type="button"
            className={styles.statTile}
            onClick={() => jumpToProjects('completed')}
          >
            <span className={styles.statValue}>{completedProjects.length}</span>
            <span className={styles.statLabel}>Completed</span>
          </button>
          <button
            type="button"
            className={`${styles.statTile} ${styles.statTileGold}`}
            onClick={() => jumpToProjects('ongoing')}
          >
            <span className={styles.statValue}>{ongoingProjects.length}</span>
            <span className={styles.statLabel}>Ongoing</span>
          </button>
          <Link href="/projects" className={styles.statTile}>
            <span className={styles.statValue}>{totalProjects}</span>
            <span className={styles.statLabel}>All Projects</span>
          </Link>
        </section>

        {/* Completed & Ongoing Projects */}
        <section
          id="projects-showcase"
          className={styles.sectionCard}
          aria-labelledby="projects-heading"
        >
          <div className={styles.sectionHeader}>
            <h2 id="projects-heading" className={styles.sectionTitle}>
              Our Projects
            </h2>
            <Link href="/projects" className={styles.sectionActionLink}>
              View all
              <CardIcon name="arrowRight" size={14} />
            </Link>
          </div>

          <div className={styles.tabsBar} role="tablist" aria-label="Project status filter">
            <button
              type="button"
              role="tab"
              id="tab-completed"
              aria-selected={projectTab === 'completed'}
              aria-controls="panel-completed"
              className={`${styles.tabBtn} ${projectTab === 'completed' ? styles.tabBtnActive : ''}`}
              onClick={() => setProjectTab('completed')}
            >
              Completed
              <span className={styles.tabCount}>{completedProjects.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              id="tab-ongoing"
              aria-selected={projectTab === 'ongoing'}
              aria-controls="panel-ongoing"
              className={`${styles.tabBtn} ${projectTab === 'ongoing' ? styles.tabBtnActive : ''}`}
              onClick={() => setProjectTab('ongoing')}
            >
              Ongoing
              <span className={styles.tabCount}>{ongoingProjects.length}</span>
            </button>
          </div>

          {projectTab === 'completed' ? (
            <div
              id="panel-completed"
              role="tabpanel"
              aria-labelledby="tab-completed"
              className={styles.projectStack}
            >
              <div className={styles.projectList}>
                {visibleCompleted.map((project) => (
                  <Link
                    key={project.slug}
                    href={`/projects/${project.slug}`}
                    className={styles.projectRow}
                  >
                    <img
                      src={project.thumb}
                      alt={project.alt}
                      className={styles.projectThumb}
                      width={76}
                      height={76}
                      loading="lazy"
                    />
                    <div className={styles.projectBody}>
                      <div className={styles.projectMetaTop}>
                        <span className={styles.statusCompleted}>Completed</span>
                        <span className={styles.projectYear}>{project.year}</span>
                      </div>
                      <span className={styles.projectTitle}>{project.title}</span>
                      <span className={styles.projectLocation}>{project.location}</span>
                    </div>
                    <span className={styles.projectArrow} aria-hidden="true">
                      <CardIcon name="arrowRight" size={16} />
                    </span>
                  </Link>
                ))}
              </div>

              {completedProjects.length > 4 ? (
                <button
                  type="button"
                  className={styles.expandProjectsBtn}
                  onClick={() => setShowAllCompleted((prev) => !prev)}
                >
                  {showAllCompleted
                    ? 'Show fewer projects'
                    : `Show all ${completedProjects.length} completed projects`}
                </button>
              ) : null}
            </div>
          ) : (
            <div
              id="panel-ongoing"
              role="tabpanel"
              aria-labelledby="tab-ongoing"
              className={styles.projectStack}
            >
              {ongoingProjects.map((project) => (
                <Link
                  key={project.slug}
                  href={`/projects/${project.slug}`}
                  className={styles.ongoingCard}
                >
                  <div className={styles.ongoingMedia}>
                    <img
                      src={project.thumb}
                      alt={project.alt}
                      className={styles.ongoingImg}
                      width={420}
                      height={220}
                    />
                    <span className={styles.ongoingBadge}>
                      <span className={styles.ongoingDot} aria-hidden="true" />
                      Ongoing · {project.year}
                    </span>
                  </div>
                  <div className={styles.ongoingContent}>
                    <div className={styles.ongoingTitleRow}>
                      <span className={styles.ongoingTitle}>{project.title}</span>
                      <CardIcon name="arrowRight" size={16} />
                    </div>
                    <span className={styles.projectLocation}>
                      {project.location} · {project.categoryLabel}
                    </span>
                    <p className={styles.ongoingSummary}>{project.summary}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Contact Details */}
        <section className={styles.sectionCard} aria-labelledby="contact-details-heading">
          <div className={styles.sectionHeader}>
            <h2 id="contact-details-heading" className={styles.sectionTitle}>
              Contact Details
            </h2>
            <span className={styles.sectionCount}>{companyContact.shortName}</span>
          </div>

          <div className={styles.detailList}>
            {detailItems.map((item) => (
              <div key={item.id} className={styles.detailRow}>
                <span className={styles.detailIcon}>
                  <CardIcon name={item.icon} size={17} />
                </span>
                <div className={styles.detailBody}>
                  <span className={styles.detailLabel}>{item.label}</span>
                  {item.href ? (
                    <a
                      href={item.href}
                      target={item.external ? '_blank' : undefined}
                      rel={item.external ? 'noopener noreferrer' : undefined}
                      className={`${styles.detailValue} ${styles.detailValueLink}`}
                    >
                      {item.value}
                    </a>
                  ) : (
                    <span className={styles.detailValue}>{item.value}</span>
                  )}
                </div>
                {item.copyText ? (
                  <button
                    type="button"
                    className={`${styles.copyBtn} ${copiedId === item.id ? styles.copyBtnDone : ''}`}
                    aria-label={`Copy ${item.label}`}
                    onClick={() => copyText(item.id, item.copyText!, item.label)}
                  >
                    <CardIcon name={copiedId === item.id ? 'check' : 'copy'} size={16} />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>

        {/* Leadership & Team Directory */}
        <section className={styles.sectionCard} aria-labelledby="team-directory-heading">
          <div className={styles.sectionHeader}>
            <h2 id="team-directory-heading" className={styles.sectionTitle}>
              Leadership &amp; Team
            </h2>
            <span className={styles.sectionCount}>{teamContacts.length} contacts</span>
          </div>

          <div className={styles.teamList}>
            {teamContacts.map((member) => {
              const isSelected = activeSlug === member.slug;
              return (
                <div
                  key={member.slug}
                  className={`${styles.teamItem} ${isSelected ? styles.teamItemActive : ''}`}
                >
                  <button
                    type="button"
                    className={styles.teamSelectBtn}
                    aria-pressed={isSelected}
                    onClick={() => selectCard(member.slug)}
                  >
                    <img
                      src={member.photo}
                      alt=""
                      className={styles.teamPhoto}
                      width={48}
                      height={48}
                      loading="lazy"
                    />
                    <span className={styles.teamInfo}>
                      <span className={styles.teamName}>{member.name}</span>
                      <span className={styles.teamRole}>{member.role}</span>
                    </span>
                  </button>
                  <a
                    href={`/api/contacts/vcard?to=${encodeURIComponent(member.slug)}`}
                    className={styles.teamSaveBtn}
                    aria-label={`Save ${member.name} contact`}
                  >
                    <CardIcon name="download" size={14} />
                    Save
                  </a>
                </div>
              );
            })}
          </div>
        </section>

        {/* Service Regions */}
        <section className={styles.sectionCard} aria-labelledby="regions-heading">
          <div className={styles.sectionHeader}>
            <h2 id="regions-heading" className={styles.sectionTitle}>
              Service Areas
            </h2>
            <span className={styles.sectionCount}>{companyContact.regions.length} areas</span>
          </div>
          <div className={styles.regionsWrap}>
            {companyContact.regions.map((region) => (
              <span key={region} className={styles.regionChip}>
                {region}
              </span>
            ))}
          </div>
        </section>

        {/* Website Links */}
        <section className={styles.sectionCard} aria-labelledby="explore-heading">
          <div className={styles.sectionHeader}>
            <h2 id="explore-heading" className={styles.sectionTitle}>
              Explore Prime Stallion
            </h2>
          </div>
          <div className={styles.siteLinksGrid}>
            <Link href="/projects" className={styles.siteLinkCard}>
              <span>Projects</span>
              <CardIcon name="arrowRight" size={16} />
            </Link>
            <Link href="/services" className={styles.siteLinkCard}>
              <span>Services</span>
              <CardIcon name="arrowRight" size={16} />
            </Link>
            <Link href="/about" className={styles.siteLinkCard}>
              <span>About Us</span>
              <CardIcon name="arrowRight" size={16} />
            </Link>
            <Link
              href="/contact"
              className={`${styles.siteLinkCard} ${styles.siteLinkAccent}`}
            >
              <span>Start a Project</span>
              <CardIcon name="arrowRight" size={16} />
            </Link>
          </div>
        </section>

        <footer className={styles.footer}>
          <span className={styles.footerBrand}>{companyContact.name}</span>
          <span>
            {companyContact.tagline} · {companyContact.headquarters}
          </span>
        </footer>
      </div>

      {/* QR Code & NFC Link Modal */}
      {qrOpen ? (
        <div
          className={styles.modalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-modal-title"
          onClick={() => setQrOpen(false)}
        >
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 id="qr-modal-title" className={styles.modalTitle}>
                Scan to Message
              </h2>
              <button
                type="button"
                className={styles.modalClose}
                aria-label="Close QR modal"
                onClick={() => setQrOpen(false)}
              >
                <CardIcon name="close" size={18} />
              </button>
            </div>

            <div className={styles.qrFrame}>
              <img
                src={companyContact.qrCode}
                alt="Prime Stallion Messenger QR Code"
                className={styles.qrImg}
                width={196}
                height={196}
              />
            </div>

            <p className={styles.modalCaption}>
              Scan to open Messenger with {companyContact.shortName}, or copy this direct link to write onto an NFC card.
            </p>

            <div className={styles.modalActions}>
              <a
                href={companyContact.messenger}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.modalPrimaryBtn}
              >
                <CardIcon name="messenger" size={18} />
                Open Messenger
              </a>
              <button
                type="button"
                className={styles.modalSecondaryBtn}
                onClick={() => {
                  const url =
                    typeof window !== 'undefined'
                      ? `${window.location.origin}${cardRelativeUrl}`
                      : cardRelativeUrl;
                  void copyText('modal-nfc', url, 'NFC card link');
                }}
              >
                <CardIcon name={copiedId === 'modal-nfc' ? 'check' : 'copy'} size={17} />
                {copiedId === 'modal-nfc' ? 'Link Copied' : 'Copy NFC Card Link'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toastMessage ? (
        <div className={styles.toast} role="status" aria-live="polite">
          {toastMessage}
        </div>
      ) : null}
    </div>
  );
}
