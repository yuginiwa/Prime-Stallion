'use client';

import { useActionState, useState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import { REVIEW_STATUS_LABELS, formatMinutesAsHours } from '@/domain/payroll';
import type { PayrollDataset } from '@/lib/payroll/dal';
import {
  fileDisputeAction,
  reviewTimeSegmentAction,
  type PayActionState,
} from '@/app/payroll/actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: PayActionState = { ok: false };

export function ReviewClient({
  role,
  dataset,
}: {
  role: UserRole;
  dataset: PayrollDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [filter, setFilter] = useState<'exceptions' | 'all'>('exceptions');
  const [revState, revAction, revPending] = useActionState(reviewTimeSegmentAction, INIT_STATE);
  const [dispState, dispAction, dispPending] = useActionState(fileDisputeAction, INIT_STATE);

  const workerMap = new Map(dataset.workers.map((w) => [w.id, w]));

  const visibleSegments = dataset.segments.filter((s) =>
    filter === 'exceptions'
      ? ['needs_confirmation', 'pending_review', 'disputed'].includes(s.review_status) ||
        s.is_missing_checkout ||
        s.has_overlap_flag ||
        (s.overtime_minutes > 0 && !s.ot_pre_authorized)
      : true,
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Attendance review &amp; exceptions</h1>
          <p className={styles.pageSub}>
            Verify missing checkouts, overlapping site intervals, standby time, and unapproved extra
            hours. Actual worked minutes are always preserved (P07); editing approved time
            invalidates stale draft pay runs (P15).
          </p>
        </div>

        <div className={styles.actions}>
          <a
            href="/api/payroll/forms/time-review"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Print Review Form 02
          </a>
        </div>
      </div>

      <div className={styles.filterBar} style={{ marginBottom: '16px' }}>
        <button
          type="button"
          className={filter === 'exceptions' ? styles.btnPrimary : styles.btnOutline}
          onClick={() => setFilter('exceptions')}
        >
          Exceptions needing review
        </button>
        <button
          type="button"
          className={filter === 'all' ? styles.btnPrimary : styles.btnOutline}
          onClick={() => setFilter('all')}
        >
          All attendance records ({dataset.segments.length})
        </button>
      </div>

      {revState.error && <div className={styles.statusErr}>{revState.error}</div>}
      {revState.ok && <div className={styles.statusOk}>{revState.message}</div>}
      {dispState.error && <div className={styles.statusErr}>{dispState.error}</div>}
      {dispState.ok && <div className={styles.statusOk}>{dispState.message}</div>}

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Time records ({visibleSegments.length})</h2>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Ref · Rev</th>
                <th>Date &amp; Worker</th>
                <th>Site · Task</th>
                <th>Recorded Times</th>
                <th className={styles.num}>Regular / OT</th>
                <th>Status &amp; Flags</th>
                <th>Verification Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleSegments.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: '#6b685d' }}>
                    No attendance exceptions pending review.
                  </td>
                </tr>
              ) : (
                visibleSegments.map((s) => {
                  const w = workerMap.get(s.worker_id);
                  return (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.segment_ref}</strong>
                        <div style={{ fontSize: '0.76rem', color: '#6b685d' }}>R{s.revision_no}</div>
                      </td>
                      <td>
                        <strong>{formatShortDate(s.work_date)}</strong>
                        <div>
                          {w?.employee_code ?? ''} · {w?.full_name ?? ''}
                        </div>
                      </td>
                      <td>
                        {s.project_code} · {s.work_code}
                        <div style={{ fontSize: '0.76rem', color: '#6b685d' }}>{s.day_type}</div>
                      </td>
                      <td>
                        In {s.time_in_text} →{' '}
                        {s.is_missing_checkout ? (
                          <strong style={{ color: '#b42318' }}>MISSING OUT</strong>
                        ) : (
                          `Out ${s.time_out_text}`
                        )}
                      </td>
                      <td className={styles.num}>
                        {s.is_missing_checkout
                          ? 'Confirm'
                          : `${formatMinutesAsHours(s.regular_minutes)} / ${formatMinutesAsHours(s.overtime_minutes)}`}
                      </td>
                      <td>
                        <strong>{REVIEW_STATUS_LABELS[s.review_status]}</strong>
                        {s.reason && (
                          <div style={{ fontSize: '0.78rem', color: '#5b5a52' }}>{s.reason}</div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'grid', gap: '6px' }}>
                          {canEdit && s.review_status !== 'locked' && (
                            <form
                              action={revAction}
                              style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}
                            >
                              <input type="hidden" name="segment_id" value={s.id} />
                              <input type="hidden" name="expected_revision" value={String(s.revision_no)} />
                              {s.is_missing_checkout && (
                                <input
                                  name="time_out"
                                  className={styles.input}
                                  placeholder="Out HH:MM"
                                  style={{ width: '96px', padding: '4px 6px' }}
                                  required
                                />
                              )}
                              <input
                                name="review_reason"
                                className={styles.input}
                                placeholder="Verification note"
                                style={{ width: '130px', padding: '4px 6px' }}
                              />
                              <button
                                type="submit"
                                name="decision"
                                value={role === 'admin' ? 'payroll_approve' : 'verify'}
                                className={`${styles.btnPrimary} ${styles.btnSmall}`}
                                disabled={revPending}
                              >
                                {role === 'admin' ? 'Approve' : 'Verify'}
                              </button>
                            </form>
                          )}
                          <a
                            href={`/api/payroll/forms/time-review?id=${s.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                          >
                            Form 02 A4
                          </a>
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

      {/* P14: Missing Inventory Tool Custody Review (NEVER auto-deducts wages!) */}
      {canEdit && dataset.workers.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Log missing-tool custody follow-up (zero automatic wage deduction — P14)</h2>
          </div>
          <form action={dispAction} className={styles.formGrid}>
            <input type="hidden" name="category" value="tool_custody_followup" />
            <label className={styles.field}>
              <span className={styles.label}>Worker</span>
              <select name="worker_id" className={styles.select} required>
                {dataset.workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.employee_code} · {w.full_name}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Custody review owner</span>
              <input name="owner_name" className={styles.input} placeholder="Site Engineer / Project Manager" />
            </label>
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Asset tag &amp; handover follow-up details</span>
              <input
                name="description"
                className={styles.input}
                placeholder="e.g. Tool tag awaiting return verification at site transfer (no automatic payroll deduction)"
                required
              />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnOutline} disabled={dispPending}>
                {dispPending ? 'Logging…' : 'Assign Custody Review'}
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
