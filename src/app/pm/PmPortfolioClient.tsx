'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { formatManilaDateReadable, formatShortDate, type UserRole } from '@/domain/cashflow';
import { OPERATIONAL_STAGE_LABELS } from '@/domain/pm';
import type { PmPortfolioDataset } from '@/lib/pm/dal';
import styles from '@/app/estimates/estimates.module.css';
import pmStyles from './pm.module.css';

export function PmPortfolioClient({
  role,
  data,
}: {
  role: UserRole;
  data: PmPortfolioDataset;
}) {
  const router = useRouter();
  const canEdit = role === 'admin' || role === 'encoder';
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('all');

  const activeSites = data.projects.filter((p) =>
    ['active', 'planned', 'for_turnover', 'setup'].includes(p.pm.operational_stage),
  );
  const lateSites = activeSites.filter((p) => p.delayDays !== null && p.delayDays > 0);
  const totalPendingReports = data.projects.reduce((s, p) => s + p.pendingReportLinesCount, 0);
  const turnoverSites = data.projects.filter((p) => p.pm.operational_stage === 'for_turnover');

  const municipalities = new Set(
    activeSites.map((p) => p.pm.municipality || p.cf.location).filter(Boolean),
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.projects.filter((item) => {
      if (stageFilter !== 'all' && item.pm.operational_stage !== stageFilter) return false;
      if (q) {
        const hay = `${item.cf.code} ${item.cf.name} ${item.cf.client_name} ${item.pm.municipality} ${item.cf.location}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.projects, search, stageFilter]);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Project portfolio</h1>
          <p className={styles.pageSub}>
            {formatManilaDateReadable(data.todayIso)} / Manila time · Operations review
          </p>
        </div>

        <div className={styles.actions}>
          <select
            aria-label="Jump to site workspace"
            className={styles.select}
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) router.push(`/pm/${e.target.value}`);
            }}
          >
            <option value="">All sites</option>
            {data.projects.map((p) => (
              <option key={p.pm.id} value={p.pm.id}>
                {p.cf.code} · {p.cf.name}
              </option>
            ))}
          </select>
          {canEdit && (
            <Link href="/pm/new" className={styles.btnPrimary}>
              + New project
            </Link>
          )}
        </div>
      </div>

      {!data.schemaReady && (
        <div className={styles.statusWarn} role="status">
          <strong>Database migration pending:</strong> Run{' '}
          <code>supabase/migrations/006_project_management_schema.sql</code> in Supabase SQL Editor
          to activate site schedules, daily diaries, and turnover tracking.
        </div>
      )}

      {/* Row 1: 4 Portfolio KPI Cards (Mockup 01) */}
      <section className={styles.kpiGrid} aria-label="Portfolio summary">
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Active projects</span>
          <strong className={styles.kpiValue}>{activeSites.length}</strong>
          <span className={styles.kpiHint}>
            Across {Math.max(1, municipalities.size)}{' '}
            {municipalities.size === 1 ? 'location' : 'municipalities'}
          </span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Forecast late</span>
          <strong className={`${styles.kpiValue} ${lateSites.length > 0 ? styles.negative : ''}`}>
            {lateSites.length} {lateSites.length === 1 ? 'site' : 'sites'}
          </strong>
          <span className={styles.kpiHint}>
            {lateSites[0]
              ? `${lateSites[0].cf.name} · ${lateSites[0].delayDays} calendar days`
              : 'All sites on schedule'}
          </span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Reports to review</span>
          <strong className={`${styles.kpiValue} ${totalPendingReports > 0 ? styles.warn : ''}`}>
            {totalPendingReports}
          </strong>
          <span className={styles.kpiHint}>Quantities awaiting engineer approval</span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Turnover prep</span>
          <strong className={styles.kpiValue}>
            {turnoverSites.length} {turnoverSites.length === 1 ? 'site' : 'sites'}
          </strong>
          <span className={styles.kpiHint}>
            {turnoverSites[0]
              ? `${turnoverSites[0].cf.name} · ${turnoverSites[0].openPunchCount} open items`
              : 'No sites in closeout'}
          </span>
        </article>
      </section>

      {/* Row 2: Active Sites Table with Planned Tick on Progress Bar (Mockup 01) */}
      <section className={styles.panel} aria-labelledby="active-sites-heading">
        <div className={styles.panelHead}>
          <h2 id="active-sites-heading">Active sites</h2>
          <div className={styles.actions}>
            <input
              type="search"
              className={styles.input}
              placeholder="Search code, client, or municipality..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ minWidth: '200px' }}
            />
            <select
              className={styles.select}
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              aria-label="Filter by operational stage"
            >
              <option value="all">All stages</option>
              {(Object.keys(OPERATIONAL_STAGE_LABELS) as Array<keyof typeof OPERATIONAL_STAGE_LABELS>).map(
                (st) => (
                  <option key={st} value={st}>
                    {OPERATIONAL_STAGE_LABELS[st]}
                  </option>
                ),
              )}
            </select>
          </div>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Project</th>
                <th>Verified / Planned</th>
                <th>Agreed Finish</th>
                <th>Forecast</th>
                <th>Last Report</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '28px' }}>
                    No projects linked to Project Management yet. Click{' '}
                    <Link href="/pm/new" style={{ fontWeight: 700 }}>
                      + New project
                    </Link>{' '}
                    to link an existing Cash Flow project or start a signed job.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isLate = item.delayDays !== null && item.delayDays > 0;
                  const behindPlan = item.variancePp < 0;
                  return (
                    <tr key={item.pm.id}>
                      <td>
                        <Link
                          href={`/pm/${item.pm.id}/schedule`}
                          style={{ fontWeight: 700, color: 'inherit', textDecoration: 'none' }}
                        >
                          {item.cf.name}
                        </Link>
                        <div className={styles.kpiHint}>
                          {item.cf.code} · {item.pm.municipality || item.cf.location || 'Site'}
                        </div>
                      </td>
                      <td style={{ minWidth: '170px' }}>
                        <div style={{ fontSize: '0.84rem', marginBottom: '5px', fontWeight: 700 }}>
                          {item.verifiedPct}% / <span className={styles.kpiHint}>{item.plannedPct}%</span>
                        </div>
                        <div className={pmStyles.progressBarWrap} title={`Black tick marks ${item.plannedPct}% planned progress`}>
                          <div
                            className={behindPlan ? pmStyles.progressFillRisk : pmStyles.progressFillGreen}
                            style={{ width: `${Math.min(100, item.verifiedPct)}%` }}
                          />
                          <div
                            className={pmStyles.plannedTick}
                            style={{ left: `${Math.min(99, item.plannedPct)}%` }}
                          />
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{item.pm.agreed_finish_date || '—'}</td>
                      <td
                        style={{ whiteSpace: 'nowrap', fontWeight: isLate ? 700 : 400 }}
                        className={isLate ? styles.negative : undefined}
                      >
                        {item.pm.forecast_finish_date || 'Forecast missing'}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {item.lastReportDate ? formatShortDate(item.lastReportDate) : 'No report yet'}
                      </td>
                      <td>
                        {isLate ? (
                          <span className={`${styles.badge} ${styles.badgeRed}`}>
                            {item.delayDays} days late
                          </span>
                        ) : item.pm.operational_stage === 'for_turnover' ? (
                          <span className={`${styles.badge} ${styles.badgeSlate}`}>Turnover prep</span>
                        ) : (
                          <span className={`${styles.badge} ${styles.badgeGreen}`}>On track</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <p className={styles.kpiHint} style={{ margin: 0 }}>
          The black tick marks planned progress at cutoff. Select any project to inspect its Gantt
          schedule, daily site diary, and cost forecast.
        </p>
      </section>

      {/* Row 3: Needs Attention Queue (Mockup 01) */}
      <section className={styles.panel} aria-labelledby="pm-attention-heading">
        <div className={styles.panelHead}>
          <h2 id="pm-attention-heading">Needs attention</h2>
          <span className={styles.kpiHint}>{data.attentionItems.length} active action items</span>
        </div>

        {data.attentionItems.length === 0 ? (
          <p className={styles.kpiHint}>No pending accomplishment reports, overdue deliveries, or open blockers today.</p>
        ) : (
          <ul className={pmStyles.attentionList}>
            {data.attentionItems.map((att) => (
              <li key={att.id} className={pmStyles.attentionRow}>
                <span className={pmStyles.dueTag}>{att.dueLabel}</span>
                <strong>{att.title}</strong>
                <span className={styles.kpiHint}>{att.owner}</span>
                <Link href={att.href} className={`${styles.btnOutline} ${styles.btnSmall}`}>
                  {att.actionLabel}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
