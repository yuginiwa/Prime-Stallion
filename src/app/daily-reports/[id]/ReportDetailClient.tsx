'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  CLAIM_STATUS_LABELS,
  REPORT_STATUS_LABELS,
  SAFETY_STATUS_LABELS,
  mergeOverlappingDisruptions,
  type DcrEventActionRow,
  type DcrEvidenceRow,
  type DcrReportRow,
  type DcrWorkClaimRow,
} from '@/domain/daily-reports';
import {
  addWorkClaimAction,
  logSiteEventAction,
  type DcrActionState,
} from '../actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: DcrActionState = { ok: false };

export function ReportDetailClient({
  role,
  report,
  claims,
  events,
  evidence,
}: {
  role: UserRole;
  report: DcrReportRow;
  claims: DcrWorkClaimRow[];
  events: DcrEventActionRow[];
  evidence: DcrEvidenceRow[];
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [showAddClaim, setShowAddClaim] = useState(false);
  const [showAddEvent, setShowAddEvent] = useState(false);

  const [claimState, claimAction, claimPending] = useActionState(addWorkClaimAction, INIT_STATE);
  const [evState, evAction, evPending] = useActionState(logSiteEventAction, INIT_STATE);

  const disruptions = events.filter((e) =>
    ['weather_disruption', 'delivery_delay', 'equipment_downtime'].includes(e.event_type),
  );
  const merged = mergeOverlappingDisruptions(
    disruptions.map((d) => ({
      id: d.id,
      activity: d.activity_affected || report.reporting_area,
      cause: d.description,
      startTime: d.start_time_text,
      endTime: d.end_time_text,
    })),
  );

  const primaryClaim = claims[0] ?? null;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link href="/daily-reports" style={{ fontSize: '0.84rem', color: '#5b5a52' }}>
            ‹ Back to Daily Reports Inbox
          </Link>
          <h1 style={{ marginTop: '6px' }}>
            {report.report_ref} · {report.project_name}
          </h1>
          <p className={styles.pageSub}>
            {report.project_code} / {report.reporting_area} · {formatShortDate(report.service_date)}{' '}
            · {report.shift_code} shift ({report.shift_start}–{report.shift_end}) · Rev{' '}
            {report.revision_no}
          </p>
        </div>

        <div className={styles.actions}>
          <a
            href={`/api/daily-reports/forms/internal-report?id=${report.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnPrimary}
          >
            Print Internal A4 PDF
          </a>
          <Link href="/daily-reports/review" className={styles.btnOutline}>
            Verify claims ›
          </Link>
        </div>
      </div>

      {claimState.error && <div className={styles.statusErr}>{claimState.error}</div>}
      {claimState.ok && <div className={styles.statusOk}>{claimState.message}</div>}
      {evState.error && <div className={styles.statusErr}>{evState.error}</div>}
      {evState.ok && <div className={styles.statusOk}>{evState.message}</div>}

      {/* Top KPI Strip matching Internal Report Page 1 */}
      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Report status</span>
          <strong className={styles.kpiValue}>{REPORT_STATUS_LABELS[report.status]}</strong>
          <span className={styles.kpiHint}>
            Safety: {SAFETY_STATUS_LABELS[report.safety_status]}
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Primary task newly verified</span>
          <strong className={styles.kpiValue}>
            {primaryClaim ? `${primaryClaim.accepted_qty} ${primaryClaim.unit}` : '0'}
          </strong>
          <span className={styles.kpiHint}>
            {primaryClaim
              ? `Target ${primaryClaim.daily_target_qty} ${primaryClaim.unit} · Reported ${primaryClaim.reported_qty} ${primaryClaim.unit}`
              : 'No work claims on shift'}
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Distinct disruption time (D17)</span>
          <strong className={styles.kpiValue}>{merged.totalDistinctLostMinutes} min</strong>
          <span className={styles.kpiHint}>
            {disruptions.length} logged interruption(s) merged cleanly
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Evidence &amp; open actions</span>
          <strong className={styles.kpiValue}>
            {evidence.length} / {events.filter((e) => e.status === 'open').length}
          </strong>
          <span className={styles.kpiHint}>Evidence files / Open actions</span>
        </article>
      </section>

      {/* Work Claims Section */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Work measured today ({claims.length})</h2>
          {canEdit && (
            <button
              type="button"
              className={`${styles.btnOutline} ${styles.btnSmall}`}
              onClick={() => setShowAddClaim((v) => !v)}
            >
              {showAddClaim ? 'Close' : '+ Add work claim'}
            </button>
          )}
        </div>

        {showAddClaim && canEdit && (
          <form
            action={async (fd) => {
              await claimAction(fd);
              setShowAddClaim(false);
            }}
            className={styles.formGrid}
            style={{ marginBottom: '16px', paddingBottom: '16px', borderBottom: '1px solid #d6d4cb' }}
          >
            <input type="hidden" name="report_id" value={report.id} />
            <label className={styles.field}>
              <span className={styles.label}>Task code</span>
              <input name="task_code" className={styles.input} placeholder="e.g. MAS-01" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Task title</span>
              <input name="task_title" className={styles.input} placeholder="Masonry wall" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Exact section</span>
              <input name="exact_section" className={styles.input} placeholder="East wall Grid A-C" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Unit</span>
              <input name="unit" className={styles.input} defaultValue="m2" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Daily target</span>
              <input type="number" step="0.01" name="daily_target_qty" className={styles.input} defaultValue="0" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Approved scope</span>
              <input type="number" step="0.01" name="approved_scope_qty" className={styles.input} defaultValue="0" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Prior verified</span>
              <input type="number" step="0.01" name="prior_verified_qty" className={styles.input} defaultValue="0" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>New qty reported today</span>
              <input type="number" step="0.01" name="reported_qty" className={styles.input} required />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={claimPending}>
                {claimPending ? 'Adding…' : 'Save Work Claim'}
              </button>
            </div>
          </form>
        )}

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Task &amp; Exact Section</th>
                <th className={styles.num}>Target</th>
                <th className={styles.num}>Prior Verified</th>
                <th className={styles.num}>Reported</th>
                <th className={styles.num}>Accepted</th>
                <th className={styles.num}>Held / Rejected</th>
                <th className={styles.num}>Scope Balance</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {claims.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '18px', color: '#6b685d' }}>
                    {report.work_status === 'no_work'
                      ? `No-work day (${report.no_work_reason}) — zero production progress added.`
                      : 'No work claims recorded on this report yet.'}
                  </td>
                </tr>
              ) : (
                claims.map((c) => {
                  const verifiedToDate = c.prior_verified_qty + c.accepted_qty;
                  return (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.task_code} · {c.task_title}</strong>
                        <div style={{ fontSize: '0.78rem', color: '#5b5a52' }}>
                          {c.exact_section || c.floor_zone} {c.drawing_ref ? `· ${c.drawing_ref}` : ''}
                        </div>
                      </td>
                      <td className={styles.num}>{c.daily_target_qty} {c.unit}</td>
                      <td className={styles.num}>{c.prior_verified_qty} {c.unit}</td>
                      <td className={styles.num}><strong>{c.reported_qty} {c.unit}</strong></td>
                      <td className={styles.num} style={{ color: '#146c43', fontWeight: 800 }}>
                        {c.accepted_qty} {c.unit}
                      </td>
                      <td className={styles.num}>
                        {c.held_qty} / {c.rejected_qty}
                      </td>
                      <td className={styles.num}>
                        {verifiedToDate} / {c.approved_scope_qty} {c.unit}
                      </td>
                      <td>{CLAIM_STATUS_LABELS[c.claim_status]}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Crew, Conditions, Events & Tomorrow Plan */}
      <div className={styles.fieldGrid}>
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Resources, conditions &amp; tomorrow’s plan</h2>
          </div>
          <div style={{ display: 'grid', gap: '8px', fontSize: '0.88rem' }}>
            <div><strong>Crew:</strong> {report.crew_summary || '—'} {report.attendance_sheet_ref ? `(Sheet ${report.attendance_sheet_ref})` : ''}</div>
            <div><strong>Equipment:</strong> {report.equipment_summary || '—'}</div>
            <div><strong>Materials / deliveries:</strong> {report.materials_summary || '—'}</div>
            <div><strong>Weather:</strong> AM {report.weather_am || '—'} · PM {report.weather_pm || '—'}</div>
            <div><strong>Tomorrow:</strong> {report.tomorrow_task || '—'} {report.tomorrow_target ? `(Target: ${report.tomorrow_target})` : ''}</div>
          </div>
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Site events &amp; follow-up actions ({events.length})</h2>
            {canEdit && (
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() => setShowAddEvent((v) => !v)}
              >
                {showAddEvent ? 'Close' : '+ Log event'}
              </button>
            )}
          </div>

          {showAddEvent && canEdit && (
            <form
              action={async (fd) => {
                await evAction(fd);
                setShowAddEvent(false);
              }}
              className={styles.formGrid}
              style={{ marginBottom: '12px' }}
            >
              <input type="hidden" name="report_id" value={report.id} />
              <input type="hidden" name="project_code" value={report.project_code} />
              <label className={styles.field}>
                <span className={styles.label}>Type</span>
                <select name="event_type" className={styles.select} defaultValue="weather_disruption">
                  <option value="weather_disruption">Weather disruption</option>
                  <option value="delivery_delay">Delivery delay</option>
                  <option value="open_action">Open action</option>
                  <option value="crew_mismatch">Attendance crew mismatch (D15)</option>
                </select>
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Start / End (HH:MM)</span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input name="start_time_text" className={styles.input} placeholder="10:45" />
                  <input name="end_time_text" className={styles.input} placeholder="11:15" />
                </div>
              </label>
              <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
                <span className={styles.label}>Description</span>
                <input name="description" className={styles.input} required />
              </label>
              <div style={{ gridColumn: '1 / -1' }}>
                <button type="submit" className={styles.btnPrimary} disabled={evPending}>
                  {evPending ? 'Logging…' : 'Save Event'}
                </button>
              </div>
            </form>
          )}

          {events.length === 0 ? (
            <p className={styles.pageSub}>No disruptions or open actions logged on this shift.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px', fontSize: '0.86rem' }}>
              {events.map((ev) => (
                <li key={ev.id}>
                  <strong>{ev.action_ref}</strong> ({ev.event_type.replaceAll('_', ' ')})
                  {ev.start_time_text ? ` [${ev.start_time_text}–${ev.end_time_text}]` : ''}:{' '}
                  {ev.description} — <em>{ev.owner_name}</em> ({ev.status})
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
