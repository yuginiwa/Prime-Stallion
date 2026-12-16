'use client';

import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { formatPhp, type UserRole } from '@/domain/cashflow';
import {
  ESTIMATE_STATUS_LABELS,
  PROJECT_TYPE_META,
  type EstimateProjectType,
  type EstimateStatus,
  type RateVersionRow,
} from '@/domain/estimates';
import type { EstimateListEntry } from '@/lib/estimates/dal';
import styles from './estimates.module.css';

type QueueFilter = 'all' | 'my_drafts' | 'in_review' | 'followup_due' | 'price_refresh';

function statusBadgeClass(status: EstimateStatus): string {
  if (status === 'approved' || status === 'issued' || status === 'closed_won') {
    return styles.badgeGreen;
  }
  if (status === 'in_review' || status === 'changes_requested') return styles.badgeAmber;
  if (status === 'expired' || status === 'closed_lost') return styles.badgeRed;
  if (status === 'draft') return styles.badgeSlate;
  return styles.badgeMuted;
}

export function EstimatesDashboardClient({
  role,
  currentUserId,
  estimates,
  rates,
  todayIso,
  schemaReady,
}: {
  role: UserRole;
  currentUserId: string;
  estimates: EstimateListEntry[];
  rates: RateVersionRow[];
  todayIso: string;
  schemaReady: boolean;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const searchRef = useRef<HTMLInputElement>(null);

  const [queue, setQueue] = useState<QueueFilter>('all');
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterStage, setFilterStage] = useState<string>('all');

  const approvedRateCount = rates.filter((r) => r.status === 'approved').length;

  const counts = useMemo(() => {
    let myDrafts = 0;
    let inReview = 0;
    let followupDue = 0;
    let priceRefresh = 0;

    for (const est of estimates) {
      if (est.owner_id === currentUserId && (est.latest_status === 'draft' || est.latest_status === 'changes_requested')) {
        myDrafts += 1;
      }
      if (est.latest_status === 'in_review') inReview += 1;
      if (est.latest_status === 'issued' && est.next_action_due && est.next_action_due <= todayIso) {
        followupDue += 1;
      }
      if (est.needsPriceRefresh && !['closed_won', 'closed_lost'].includes(est.latest_status)) {
        priceRefresh += 1;
      }
    }
    return { myDrafts, inReview, followupDue, priceRefresh };
  }, [estimates, currentUserId, todayIso]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return estimates.filter((est) => {
      if (queue === 'my_drafts') {
        if (est.owner_id !== currentUserId || !['draft', 'changes_requested'].includes(est.latest_status)) {
          return false;
        }
      } else if (queue === 'in_review' && est.latest_status !== 'in_review') {
        return false;
      } else if (queue === 'followup_due') {
        if (est.latest_status !== 'issued' || !est.next_action_due || est.next_action_due > todayIso) {
          return false;
        }
      } else if (queue === 'price_refresh' && !est.needsPriceRefresh) {
        return false;
      }

      if (filterType !== 'all' && est.project_type !== filterType) return false;
      if (filterStage !== 'all' && est.latest_status !== filterStage) return false;

      if (q) {
        const hay = `${est.estimate_no} ${est.client_name} ${est.project_name} ${est.municipality} ${est.province} ${est.lead_ref} ${est.ownerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [estimates, queue, search, filterType, filterStage, currentUserId, todayIso]);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Construction Cost Estimator</h1>
          <p className={styles.pageSub}>
            Preliminary pre-construction estimates for client inquiries — kept separate from formal
            quotations, signed contracts, and Cash Flow reports.
          </p>
        </div>

        <div className={styles.actions}>
          {canEdit && (
            <>
              <Link href="/estimates/new" className={styles.btnPrimary}>
                + New estimate
              </Link>
              <Link href="/estimates/new?mode=budget_first" className={styles.btnDark}>
                Calculate from budget
              </Link>
            </>
          )}
          <button
            type="button"
            className={styles.btnOutline}
            onClick={() => searchRef.current?.focus()}
          >
            Find previous estimate
          </button>
        </div>
      </div>

      {!schemaReady && (
        <div className={styles.statusWarn} role="status">
          <strong>Database migration pending:</strong> Run{' '}
          <code>supabase/migrations/004_estimates_schema.sql</code> in Supabase SQL Editor to save
          estimates, revisions, and approved rates. You can already test live calculations in the{' '}
          <Link href="/estimates/new" style={{ color: 'inherit', fontWeight: 700 }}>
            Calculator
          </Link>
          .
        </div>
      )}

      {schemaReady && approvedRateCount === 0 && (
        <div className={styles.statusWarn} role="status">
          <strong>No published rates yet:</strong> All seeded rates start as{' '}
          <em>inactive examples</em>.{' '}
          {role === 'admin' ? (
            <Link href="/estimates/settings/rates" style={{ color: 'inherit', fontWeight: 700 }}>
              Open Rate Library to publish approved selling rates ›
            </Link>
          ) : (
            'Ask a Pricing Admin to publish approved selling rates before issuing client copies.'
          )}
        </div>
      )}

      {/* 4 Actionable Queue Cards */}
      <section className={styles.kpiGrid} aria-label="Estimator work queues">
        <button
          type="button"
          className={`${styles.kpiBtn} ${queue === 'my_drafts' ? styles.kpiBtnActive : ''}`}
          onClick={() => setQueue(queue === 'my_drafts' ? 'all' : 'my_drafts')}
        >
          <span className={styles.kpiLabel}>My drafts</span>
          <strong className={styles.kpiValue}>{counts.myDrafts}</strong>
          <span className={styles.kpiHint}>Drafts &amp; changes requested</span>
        </button>

        <button
          type="button"
          className={`${styles.kpiBtn} ${queue === 'in_review' ? styles.kpiBtnActive : ''}`}
          onClick={() => setQueue(queue === 'in_review' ? 'all' : 'in_review')}
        >
          <span className={styles.kpiLabel}>Awaiting review</span>
          <strong className={styles.kpiValue}>{counts.inReview}</strong>
          <span className={styles.kpiHint}>Submitted for estimator / admin sign-off</span>
        </button>

        <button
          type="button"
          className={`${styles.kpiBtn} ${queue === 'followup_due' ? styles.kpiBtnActive : ''}`}
          onClick={() => setQueue(queue === 'followup_due' ? 'all' : 'followup_due')}
        >
          <span className={styles.kpiLabel}>Follow-up due</span>
          <strong className={styles.kpiValue}>{counts.followupDue}</strong>
          <span className={styles.kpiHint}>Issued estimates due on or before today</span>
        </button>

        <button
          type="button"
          className={`${styles.kpiBtn} ${queue === 'price_refresh' ? styles.kpiBtnActive : ''}`}
          onClick={() => setQueue(queue === 'price_refresh' ? 'all' : 'price_refresh')}
        >
          <span className={styles.kpiLabel}>Price refresh needed</span>
          <strong className={styles.kpiValue}>{counts.priceRefresh}</strong>
          <span className={styles.kpiHint}>Sample rates or newer rate version published</span>
        </button>
      </section>

      {/* Search & Filters */}
      <section className={styles.panel} aria-label="Search estimates">
        <div className={styles.actions}>
          <input
            ref={searchRef}
            type="search"
            className={styles.input}
            aria-label="Search by client, estimate reference, municipality, or lead"
            placeholder="Search client, PS-EST-..., municipality, or lead ref..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ flex: '1 1 240px' }}
          />
          <select
            className={styles.select}
            aria-label="Filter by project type"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
          >
            <option value="all">All project types</option>
            {(Object.keys(PROJECT_TYPE_META) as EstimateProjectType[]).map((k) => (
              <option key={k} value={k}>
                {PROJECT_TYPE_META[k].label}
              </option>
            ))}
          </select>
          <select
            className={styles.select}
            aria-label="Filter by stage"
            value={filterStage}
            onChange={(e) => setFilterStage(e.target.value)}
          >
            <option value="all">All stages</option>
            {(Object.keys(ESTIMATE_STATUS_LABELS) as EstimateStatus[]).map((st) => (
              <option key={st} value={st}>
                {ESTIMATE_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
          {queue !== 'all' && (
            <button
              type="button"
              className={`${styles.btnOutline} ${styles.btnSmall}`}
              onClick={() => setQueue('all')}
            >
              Clear queue filter
            </button>
          )}
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Estimate &amp; Rev</th>
                <th>Client &amp; Location</th>
                <th>Selected Scenario</th>
                <th className={styles.num}>Preliminary Estimate</th>
                <th className={styles.num}>vs. Budget</th>
                <th>Stage</th>
                <th>Next Action</th>
                <th>Open</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '28px' }}>
                    {estimates.length === 0
                      ? 'No saved estimates yet. Start a New estimate or Calculate from budget above.'
                      : 'No estimates match your current filter.'}
                  </td>
                </tr>
              ) : (
                filtered.map((est) => {
                  const scen = est.selectedScenario;
                  const diff = scen?.budget_diff_cents ?? null;
                  return (
                    <tr key={est.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <Link
                          href={`/estimates/${est.id}`}
                          style={{ fontWeight: 700, color: 'inherit', textDecoration: 'none' }}
                        >
                          {est.estimate_no}
                        </Link>
                        <div className={styles.kpiHint}>
                          R{String(est.current_revision_no).padStart(2, '0')} · {est.ownerName}
                          {est.is_restricted ? ' · Restricted' : ''}
                        </div>
                      </td>
                      <td>
                        <strong>{est.client_name || 'Quick / Anonymous Calc'}</strong>
                        <div className={styles.kpiHint}>
                          {est.project_name}
                          {est.municipality ? ` · ${est.municipality}` : ''}
                          {est.province ? `, ${est.province}` : ''}
                        </div>
                      </td>
                      <td>
                        {scen ? (
                          <>
                            <strong>{scen.label}</strong>
                            <div className={styles.kpiHint}>
                              {scen.total_area_sqm} m²
                              {!scen.is_complete ? ' · Partial scope' : ''}
                              {scen.uses_sample_rates ? ' · Sample rates' : ''}
                            </div>
                          </>
                        ) : (
                          <span className={styles.kpiHint}>No scenario</span>
                        )}
                      </td>
                      <td className={styles.num}>
                        {scen ? (
                          <strong>{formatPhp(scen.preliminary_total_cents, { wholeOnly: true })}</strong>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td
                        className={`${styles.num} ${
                          diff === null ? '' : diff >= 0 ? styles.positive : styles.negative
                        }`}
                      >
                        {diff === null ? (
                          <span className={styles.kpiHint}>No budget</span>
                        ) : diff >= 0 ? (
                          `${formatPhp(diff, { wholeOnly: true })} left`
                        ) : (
                          `${formatPhp(Math.abs(diff), { wholeOnly: true })} over`
                        )}
                      </td>
                      <td>
                        <span className={`${styles.badge} ${statusBadgeClass(est.latest_status)}`}>
                          {ESTIMATE_STATUS_LABELS[est.latest_status]}
                        </span>
                        {est.needsPriceRefresh && (
                          <div className={styles.kpiHint} style={{ color: '#8a5a00' }}>
                            Refresh rate
                          </div>
                        )}
                      </td>
                      <td>
                        <div>{est.next_action || '—'}</div>
                        {est.next_action_due && (
                          <div className={styles.kpiHint}>Due {est.next_action_due}</div>
                        )}
                      </td>
                      <td>
                        <div className={styles.actions} style={{ gap: '6px' }}>
                          <Link
                            href={`/estimates/${est.id}`}
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                          >
                            Open ›
                          </Link>
                          {est.latest_status === 'in_review' && (
                            <Link
                              href={`/estimates/${est.id}/review`}
                              className={`${styles.btnPrimary} ${styles.btnSmall}`}
                            >
                              Review
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
