'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  REPORT_STATUS_LABELS,
  SAFETY_STATUS_LABELS,
  WORK_STATUS_LABELS,
  computeReportingCoverage,
} from '@/domain/daily-reports';
import type { DcrDataset } from '@/lib/daily-reports/dal';
import { resolveEventAction, type DcrActionState } from './actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: DcrActionState = { ok: false };

export function DcrInboxClient({
  role,
  dataset,
  todayIso,
  initialProjectId = '',
}: {
  role: UserRole;
  dataset: DcrDataset;
  todayIso: string;
  initialProjectId?: string;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [projectFilter, setProjectFilter] = useState(initialProjectId);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [resState, resAction, resPending] = useActionState(resolveEventAction, INIT_STATE);

  const visibleReports = dataset.reports.filter((r) => {
    if (projectFilter && r.cf_project_id !== projectFilter && r.project_code !== projectFilter) {
      return false;
    }
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return `${r.report_ref} ${r.project_code} ${r.project_name} ${r.reporting_area} ${r.attendance_sheet_ref}`
      .toLowerCase()
      .includes(q);
  });

  // Coverage stats across scheduled slots (D05)
  const reportBySlot = new Map(dataset.reports.map((r) => [r.slot_id, r]));
  const slotStatuses = dataset.slots.map((s) => {
    const rep = reportBySlot.get(s.id);
    return {
      status: rep ? rep.status : ('missing' as const),
      isLate: rep?.is_late ?? false,
    };
  });
  const coverage = computeReportingCoverage(slotStatuses);

  const pendingClaims = dataset.claims.filter((c) =>
    ['pending', 'held', 'returned', 'partially_verified'].includes(c.claim_status),
  );
  const openActions = dataset.events.filter((e) => e.status === 'open');
  const staleReleases = dataset.releases.filter((r) => r.status === 'superseded_needs_reissue');

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Daily construction reports</h1>
          <p className={styles.pageSub}>
            Asia/Manila · {formatShortDate(todayIso)} · Cross-project site diary inbox. Verified
            measurements update progress once while keeping Payroll, Inventory, and Client Releases
            under their own approval controls.
          </p>
        </div>

        <div className={styles.actions}>
          <a
            href="/api/daily-reports/forms/field-record"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Print Paper Form 01
          </a>
          {canEdit && (
            <Link href="/daily-reports/new" className={styles.btnPrimary}>
              + Log Shift Report ›
            </Link>
          )}
        </div>
      </div>

      {!dataset.schemaReady && (
        <div className={styles.statusWarn} role="status">
          <strong>Database migration required:</strong> Run{' '}
          <code>supabase/migrations/013_daily_reports_schema.sql</code> in Supabase SQL Editor to
          persist Daily Construction Reports, engineer split decisions, photo logs, and client
          progress updates.
        </div>
      )}

      {staleReleases.length > 0 && (
        <div className={styles.statusWarn} role="status">
          <strong>Client update review needed (D21):</strong> {staleReleases.length} previously
          released client update(s) had post-release quantity corrections. Review and issue a
          revised copy in{' '}
          <Link href="/daily-reports/exports" style={{ fontWeight: 700, color: 'inherit' }}>
            Exports &amp; Client ›
          </Link>
        </div>
      )}

      {resState.error && <div className={styles.statusErr}>{resState.error}</div>}
      {resState.ok && <div className={styles.statusOk}>{resState.message}</div>}

      {/* Coverage & Workload KPI Strip (D05) */}
      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Reporting coverage</span>
          <strong className={styles.kpiValue}>
            {coverage.expectedCount > 0 ? `${coverage.submittedPct}%` : '—'}
          </strong>
          <span className={styles.kpiHint}>
            {coverage.submittedCount}/{coverage.expectedCount} slots submitted · {coverage.verifiedPct}% verified
          </span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Claims awaiting review</span>
          <strong className={`${styles.kpiValue} ${pendingClaims.length > 0 ? styles.warn : ''}`}>
            {pendingClaims.length}
          </strong>
          <span className={styles.kpiHint}>
            <Link href="/daily-reports/review" style={{ color: 'inherit' }}>
              Open engineer verification queue ›
            </Link>
          </span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Open site actions</span>
          <strong className={`${styles.kpiValue} ${openActions.length > 0 ? styles.warn : ''}`}>
            {openActions.length}
          </strong>
          <span className={styles.kpiHint}>Carried forward by ID until owner resolves (D18)</span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Client progress updates</span>
          <strong className={styles.kpiValue}>{dataset.releases.length}</strong>
          <span className={styles.kpiHint}>
            <Link href="/daily-reports/exports" style={{ color: 'inherit' }}>
              Preview or release client copy ›
            </Link>
          </span>
        </article>
      </section>

      {/* Filters */}
      <div className={styles.filterBar} style={{ marginBottom: '16px' }}>
        <select
          aria-label="Filter by project"
          className={styles.select}
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
        >
          <option value="">All projects ({dataset.projects.length})</option>
          {dataset.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} · {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          className={styles.select}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All statuses</option>
          <option value="draft">Draft</option>
          <option value="submitted">Submitted</option>
          <option value="in_review">In review</option>
          <option value="returned">Returned</option>
          <option value="partially_verified">Partially verified</option>
          <option value="verified">Verified</option>
        </select>

        <input
          type="search"
          className={styles.input}
          placeholder="Search DCR ref, project, area, or attendance sheet…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ flex: 1, minWidth: '240px' }}
        />
      </div>

      {/* Reports Register Table */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Daily construction reports ({visibleReports.length})</h2>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Report Ref</th>
                <th>Project &amp; Area</th>
                <th>Service Date · Shift</th>
                <th>Work &amp; Safety</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleReports.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: '#6b685d' }}>
                    No daily construction reports filed yet. Click &ldquo;+ Log Shift Report&rdquo;
                    above to record your first shift.
                  </td>
                </tr>
              ) : (
                visibleReports.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link
                        href={`/daily-reports/${r.id}`}
                        style={{ fontWeight: 800, color: '#111210', textDecoration: 'none' }}
                      >
                        {r.report_ref}
                      </Link>
                      <div style={{ fontSize: '0.76rem', color: '#6b685d' }}>
                        Rev {r.revision_no} {r.is_late ? '· Late' : ''}
                      </div>
                    </td>
                    <td>
                      <strong>
                        {r.project_code} · {r.project_name}
                      </strong>
                      <div style={{ fontSize: '0.78rem', color: '#5b5a52' }}>{r.reporting_area}</div>
                    </td>
                    <td>
                      {formatShortDate(r.service_date)} · {r.shift_code}
                      <div style={{ fontSize: '0.76rem', color: '#6b685d' }}>
                        {r.shift_start}–{r.shift_end}
                      </div>
                    </td>
                    <td>
                      {WORK_STATUS_LABELS[r.work_status]}
                      <div style={{ fontSize: '0.76rem', color: '#5b5a52' }}>
                        Safety: {SAFETY_STATUS_LABELS[r.safety_status]}
                      </div>
                    </td>
                    <td>
                      <strong>{REPORT_STATUS_LABELS[r.status]}</strong>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <Link
                          href={`/daily-reports/${r.id}`}
                          className={`${styles.btnPrimary} ${styles.btnSmall}`}
                        >
                          Open ›
                        </Link>
                        <a
                          href={`/api/daily-reports/forms/internal-report?id=${r.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${styles.btnOutline} ${styles.btnSmall}`}
                        >
                          Internal A4
                        </a>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Carried-Forward Open Actions (D18) */}
      {openActions.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Open site actions &amp; blockers ({openActions.length})</h2>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Action ID</th>
                  <th>Project · Type</th>
                  <th>Details</th>
                  <th>Owner &amp; Due Date</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {openActions.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.action_ref}</strong></td>
                    <td>
                      {a.project_code} · {a.event_type.replaceAll('_', ' ')}
                    </td>
                    <td>
                      {a.description}
                      {a.start_time_text && (
                        <div style={{ fontSize: '0.76rem', color: '#5b5a52' }}>
                          Interval: {a.start_time_text}–{a.end_time_text}
                        </div>
                      )}
                    </td>
                    <td>
                      {a.owner_name}
                      {a.due_date ? ` · Due ${formatShortDate(a.due_date)}` : ''}
                    </td>
                    <td>
                      {canEdit && (
                        <form action={resAction}>
                          <input type="hidden" name="event_id" value={a.id} />
                          <button
                            type="submit"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            disabled={resPending}
                          >
                            Mark Resolved
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
