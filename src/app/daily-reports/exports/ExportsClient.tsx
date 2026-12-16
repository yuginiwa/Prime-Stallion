'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  buildClientSafeProgressUpdate,
  computeWeeklyProgressSummary,
} from '@/domain/daily-reports';
import type { DcrDataset } from '@/lib/daily-reports/dal';
import { createOrReleaseClientUpdateAction, type DcrActionState } from '../actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: DcrActionState = { ok: false };

const RELEASE_STATUS_LABELS: Record<
  'draft' | 'approved' | 'released' | 'superseded_needs_reissue',
  string
> = {
  draft: 'Draft',
  approved: 'Approved preview',
  released: 'Released to client',
  superseded_needs_reissue: 'Superseded — review & reissue (D21)',
};

export function ExportsClient({
  role,
  dataset,
}: {
  role: UserRole;
  dataset: DcrDataset;
}) {
  const isAdmin = role === 'admin';
  const [selectedReportId, setSelectedReportId] = useState(dataset.reports[0]?.id ?? '');
  const [internalPdfReportId, setInternalPdfReportId] = useState(dataset.reports[0]?.id ?? '');
  const [relState, relAction, relPending] = useActionState(
    createOrReleaseClientUpdateAction,
    INIT_STATE,
  );

  const reportById = new Map(dataset.reports.map((r) => [r.id, r]));
  const selectedReport = reportById.get(selectedReportId) ?? null;

  // Approved client-safe photos for selected report (D20)
  const selectedReportEvidence = dataset.evidence.filter((e) => e.report_id === selectedReportId);
  const selectedApprovedEvidence = selectedReportEvidence.filter(
    (e) => e.client_approved_derivative,
  );

  // Preview guard confirming D20 isolation before releasing
  const previewSafety = selectedReport
    ? buildClientSafeProgressUpdate({
        projectName: selectedReport.project_name,
        cutoffDate: selectedReport.service_date,
        verifiedPct: 0,
        plannedPct: null,
        completedSummary: '',
        nextSummary: '',
        agreedFinishDate: null,
        forecastFinishDate: null,
        nextUpdateDate: null,
        allEvidence: selectedReportEvidence.map((e) => ({
          id: e.id,
          caption: e.caption,
          clientApprovedDerivative: e.client_approved_derivative,
        })),
      })
    : null;

  const staleReleases = dataset.releases.filter((r) => r.status === 'superseded_needs_reissue');

  // Weekly Progress Summary Reconciliation (D23) grouped by project + task + unit
  const weeklyMap = new Map<
    string,
    {
      projectCode: string;
      taskCode: string;
      taskTitle: string;
      unit: string;
      openingVerifiedQty: number;
      currentWeekVerifiedDelta: number;
      priorPeriodLateApprovalDelta: number;
      approvedBaselineQty: number;
    }
  >();

  for (const claim of dataset.claims) {
    const rep = reportById.get(claim.report_id);
    const projectCode = rep?.project_code ?? 'PROJECT';
    const key = `${projectCode}::${claim.task_code}::${claim.unit}`;
    const existing = weeklyMap.get(key) ?? {
      projectCode,
      taskCode: claim.task_code,
      taskTitle: claim.task_title,
      unit: claim.unit,
      openingVerifiedQty: claim.prior_verified_qty,
      currentWeekVerifiedDelta: 0,
      priorPeriodLateApprovalDelta: 0,
      approvedBaselineQty: claim.approved_scope_qty,
    };
    existing.openingVerifiedQty = Math.min(existing.openingVerifiedQty, claim.prior_verified_qty);
    existing.approvedBaselineQty = Math.max(existing.approvedBaselineQty, claim.approved_scope_qty);

    const claimMoves = dataset.movements.filter((m) => m.claim_id === claim.id);
    if (claimMoves.length > 0) {
      for (const m of claimMoves) {
        if (m.is_prior_period_adjustment) {
          existing.priorPeriodLateApprovalDelta += m.signed_qty;
        } else {
          existing.currentWeekVerifiedDelta += m.signed_qty;
        }
      }
    } else {
      existing.currentWeekVerifiedDelta += claim.accepted_qty;
    }

    weeklyMap.set(key, existing);
  }

  const weeklyRows = Array.from(weeklyMap.values()).map((row) => ({
    ...row,
    summary: computeWeeklyProgressSummary({
      openingVerifiedQty: row.openingVerifiedQty,
      currentWeekVerifiedDelta: row.currentWeekVerifiedDelta,
      priorPeriodLateApprovalDelta: row.priorPeriodLateApprovalDelta,
      approvedBaselineQty: row.approvedBaselineQty,
    }),
  }));

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Exports, A4 forms &amp; client updates</h1>
          <p className={styles.pageSub}>
            Print official A4 Internal Reports, Client Progress Updates (strictly client-safe per
            D20/D21), blank Paper Fallback Forms 01 &amp; 02, and formula-safe CSV registers.
          </p>
        </div>

        <div className={styles.actions}>
          <Link href="/daily-reports/photos" className={styles.btnOutline}>
            Approve Client Photos ›
          </Link>
        </div>
      </div>

      {!dataset.schemaReady && (
        <div className={styles.statusWarn} role="status">
          <strong>Database migration required:</strong> Run{' '}
          <code>supabase/migrations/013_daily_reports_schema.sql</code> in Supabase SQL Editor to
          enable Client Progress Releases and Weekly Reconciliation.
        </div>
      )}

      {staleReleases.length > 0 && (
        <div className={styles.statusWarn} role="status">
          <strong>Action required (D21):</strong> {staleReleases.length} released client progress
          update(s) were affected by a post-release quantity correction. The original version is
          preserved — create and release a revised version below after PM review.
        </div>
      )}

      {relState.error && <div className={styles.statusErr}>{relState.error}</div>}
      {relState.ok && <div className={styles.statusOk}>{relState.message}</div>}

      {/* Official Forms & CSV Registers */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Official printable A4 forms &amp; CSV registers</h2>
        </div>

        <div className={styles.formGrid}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <strong>Blank Paper Fallback Forms (A4)</strong>
            <span style={{ fontSize: '0.82rem', color: '#5b5a52' }}>
              Keep printed blanks in the site office when power or signal is unavailable.
            </span>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <a
                href="/api/daily-reports/forms/field-record"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.btnOutline}
              >
                01 Field Record PDF
              </a>
              <a
                href="/api/daily-reports/forms/events-review"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.btnOutline}
              >
                02 Review &amp; Events PDF
              </a>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <strong>Internal Daily Report (A4 PDF)</strong>
            <span style={{ fontSize: '0.82rem', color: '#5b5a52' }}>
              Full 4-KPI internal report with work measured, crew, equipment, events, and sign-off.
            </span>
            {dataset.reports.length === 0 ? (
              <span style={{ fontSize: '0.82rem', color: '#6b685d' }}>
                No reports logged yet.
              </span>
            ) : (
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  className={styles.select}
                  value={internalPdfReportId}
                  onChange={(e) => setInternalPdfReportId(e.target.value)}
                  aria-label="Select internal report for A4 PDF"
                  style={{ maxWidth: '240px' }}
                >
                  {dataset.reports.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.report_ref} · {r.project_code} · {r.service_date}
                    </option>
                  ))}
                </select>
                <a
                  href={`/api/daily-reports/forms/internal-report?id=${internalPdfReportId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.btnPrimary}
                >
                  Open Internal PDF
                </a>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', gridColumn: '1 / -1' }}>
            <strong>Authenticated CSV Registers (Formula-Injection Safe)</strong>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <a href="/api/daily-reports/export?kind=register" className={styles.btnOutline}>
                Download Reports CSV
              </a>
              <a href="/api/daily-reports/export?kind=claims" className={styles.btnOutline}>
                Download Work Claims CSV
              </a>
              <a href="/api/daily-reports/export?kind=actions" className={styles.btnOutline}>
                Download Events &amp; Actions CSV
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Client Progress Update Builder (D20 / D21) */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Prepare client progress update (D20 / D21)</h2>
        </div>

        {!isAdmin ? (
          <p className={styles.pageSub}>
            Only an <strong>Admin / Project Manager</strong> can approve and release Client
            Progress Updates. Contact your Project Manager to review and publish a client-safe copy.
          </p>
        ) : dataset.reports.length === 0 ? (
          <p className={styles.pageSub}>
            Log and verify at least one shift report before preparing a Client Progress Update.
          </p>
        ) : (
          <form action={relAction} className={styles.formGrid}>
            <label className={styles.field}>
              <span className={styles.label}>Source daily report</span>
              <select
                name="report_id"
                className={styles.select}
                value={selectedReportId}
                onChange={(e) => setSelectedReportId(e.target.value)}
                required
              >
                {dataset.reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.report_ref} · {r.project_code} · {r.service_date} ({r.status})
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Verified progress (%)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                name="verified_pct"
                className={styles.input}
                placeholder="e.g. 46.8"
                required
              />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Planned progress (%) (optional)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                name="planned_pct"
                className={styles.input}
                placeholder="e.g. 50.0"
              />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Agreed finish date</span>
              <input type="date" name="agreed_finish_date" className={styles.input} />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Forecast finish date</span>
              <input type="date" name="forecast_finish_date" className={styles.input} />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Next scheduled client update</span>
              <input type="date" name="next_update_date" className={styles.input} />
            </label>

            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>What we completed (neutral client wording)</span>
              <textarea
                name="completed_summary"
                rows={3}
                className={styles.textarea}
                placeholder="One milestone or verified deliverable per line — omit internal costs, payroll, and restricted safety logs."
                required
              />
            </label>

            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>What comes next</span>
              <textarea
                name="next_summary"
                rows={2}
                className={styles.textarea}
                placeholder="Planned upcoming work packages and inspections."
              />
            </label>

            <div
              style={{
                gridColumn: '1 / -1',
                padding: '10px 12px',
                borderRadius: '8px',
                background: '#f7f5ee',
                border: '1px solid #d6d4cb',
                fontSize: '0.82rem',
                color: '#3f3e37',
              }}
            >
              <strong>Client-safety guard (D20):</strong> Attaching{' '}
              <strong>{selectedApprovedEvidence.length}</strong> explicitly client-approved photo
              derivative(s) out of {selectedReportEvidence.length} total report photo(s).
              {previewSafety &&
                !previewSafety.includesInternalCosts &&
                !previewSafety.includesPeopleRecords &&
                !previewSafety.includesRestrictedIncidents && (
                  <span>
                    {' '}
                    Internal costs, people records, restricted incidents, and raw internal links
                    are automatically excluded.
                  </span>
                )}
            </div>

            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="submit"
                name="release_now"
                value="false"
                className={styles.btnOutline}
                disabled={relPending}
              >
                Save Approved Preview
              </button>
              <button
                type="submit"
                name="release_now"
                value="true"
                className={styles.btnPrimary}
                disabled={relPending}
              >
                {relPending ? 'Publishing…' : 'Approve & Release Client Copy'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Client Releases Register */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Client progress releases ({dataset.releases.length})</h2>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Release Ref &amp; Ver</th>
                <th>Project &amp; Cutoff</th>
                <th className={styles.num}>Verified vs Plan</th>
                <th className={styles.num}>Approved Photos</th>
                <th>Status</th>
                <th>Client PDF</th>
              </tr>
            </thead>
            <tbody>
              {dataset.releases.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '22px', color: '#6b685d' }}>
                    No client progress updates have been issued yet.
                  </td>
                </tr>
              ) : (
                dataset.releases.map((rel) => {
                  const gap =
                    rel.planned_pct !== null
                      ? Number((rel.verified_pct - rel.planned_pct).toFixed(1))
                      : null;
                  const isStale = rel.status === 'superseded_needs_reissue';
                  return (
                    <tr key={rel.id}>
                      <td>
                        <strong>{rel.release_ref}</strong>
                        <div style={{ fontSize: '0.76rem', color: '#6b685d' }}>
                          Version {rel.release_version}
                        </div>
                      </td>
                      <td>
                        <strong>
                          {rel.project_code} · {rel.project_name}
                        </strong>
                        <div style={{ fontSize: '0.76rem', color: '#6b685d' }}>
                          Cutoff {formatShortDate(rel.cutoff_date)}
                        </div>
                      </td>
                      <td className={styles.num}>
                        <strong>{rel.verified_pct.toFixed(1)}%</strong>
                        {rel.planned_pct !== null && (
                          <div style={{ fontSize: '0.75rem', color: '#5b5a52' }}>
                            Plan {rel.planned_pct.toFixed(1)}% ({gap !== null && gap >= 0 ? '+' : ''}
                            {gap} pp)
                          </div>
                        )}
                      </td>
                      <td className={styles.num}>{rel.approved_evidence_ids.length}</td>
                      <td>
                        <strong style={{ color: isStale ? '#b42318' : '#111210' }}>
                          {RELEASE_STATUS_LABELS[rel.status]}
                        </strong>
                      </td>
                      <td>
                        <a
                          href={`/api/daily-reports/forms/client-update?id=${rel.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${styles.btnOutline} ${styles.btnSmall}`}
                        >
                          Open Client PDF
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Weekly Progress Reconciliation Summary (D23) */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Weekly progress reconciliation (D23)</h2>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Project &amp; Task</th>
                <th className={styles.num}>Opening Verified</th>
                <th className={styles.num}>Current Accepted</th>
                <th className={styles.num}>Prior-Period Adj.</th>
                <th className={styles.num}>Closing Verified</th>
                <th className={styles.num}>Approved Baseline</th>
                <th>Reconciliation</th>
              </tr>
            </thead>
            <tbody>
              {weeklyRows.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '22px', color: '#6b685d' }}>
                    No verified work claims recorded yet. Once engineers approve shift work claims,
                    opening + period accepted + prior-period adjustments reconcile here.
                  </td>
                </tr>
              ) : (
                weeklyRows.map((row) => (
                  <tr key={`${row.projectCode}-${row.taskCode}-${row.unit}`}>
                    <td>
                      <strong>
                        {row.projectCode} · {row.taskCode}
                      </strong>
                      <div style={{ fontSize: '0.76rem', color: '#6b685d' }}>{row.taskTitle}</div>
                    </td>
                    <td className={styles.num}>
                      {row.summary.openingVerifiedQty} {row.unit}
                    </td>
                    <td className={styles.num}>
                      {row.summary.currentWeekVerifiedDelta >= 0 ? '+' : ''}
                      {row.summary.currentWeekVerifiedDelta} {row.unit}
                    </td>
                    <td className={styles.num}>
                      {row.summary.priorPeriodLateApprovalDelta >= 0 ? '+' : ''}
                      {row.summary.priorPeriodLateApprovalDelta} {row.unit}
                    </td>
                    <td className={styles.num}>
                      <strong>
                        {row.summary.closingVerifiedQty} {row.unit}
                      </strong>
                    </td>
                    <td className={styles.num}>
                      {row.summary.approvedBaselineQty > 0
                        ? `${row.summary.approvedBaselineQty} ${row.unit}`
                        : 'Unmapped (D12)'}
                    </td>
                    <td>
                      <strong
                        style={{ color: row.summary.equationBalances ? '#166534' : '#b42318' }}
                      >
                        {row.summary.equationBalances ? 'Balanced' : 'Check delta'}
                      </strong>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
