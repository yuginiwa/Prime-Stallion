'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import { CLAIM_STATUS_LABELS } from '@/domain/daily-reports';
import type { DcrDataset } from '@/lib/daily-reports/dal';
import { decideWorkClaimAction, type DcrActionState } from '../actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: DcrActionState = { ok: false };

export function ReviewQueueClient({
  userId,
  role,
  dataset,
}: {
  userId: string;
  role: UserRole;
  dataset: DcrDataset;
}) {
  const canVerify = role === 'admin' || role === 'encoder';
  const [tab, setTab] = useState<'pending' | 'verified'>('pending');
  const [state, action, pending] = useActionState(decideWorkClaimAction, INIT_STATE);

  const repMap = new Map(dataset.reports.map((r) => [r.id, r]));

  const visibleClaims = dataset.claims.filter((c) =>
    tab === 'pending'
      ? ['pending', 'partially_verified', 'held', 'returned'].includes(c.claim_status)
      : c.claim_status === 'verified' || c.claim_status === 'rejected',
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Engineer verification queue</h1>
          <p className={styles.pageSub}>
            Accept, partially accept &amp; hold, return, reject, or post signed post-acceptance
            corrections (D06–D14). Reporters cannot approve their own claims (D19).
          </p>
        </div>

        <div className={styles.actions}>
          <a
            href="/api/daily-reports/forms/events-review"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Print Review Sheet 02
          </a>
        </div>
      </div>

      <div className={styles.filterBar} style={{ marginBottom: '16px' }}>
        <button
          type="button"
          className={tab === 'pending' ? styles.btnPrimary : styles.btnOutline}
          onClick={() => setTab('pending')}
        >
          Awaiting decision / Held
        </button>
        <button
          type="button"
          className={tab === 'verified' ? styles.btnPrimary : styles.btnOutline}
          onClick={() => setTab('verified')}
        >
          Verified / Post-acceptance corrections (D09)
        </button>
      </div>

      {state.error && <div className={styles.statusErr}>{state.error}</div>}
      {state.ok && <div className={styles.statusOk}>{state.message}</div>}

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Work claims ({visibleClaims.length})</h2>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Report &amp; Date</th>
                <th>Task · Section · Drawing</th>
                <th className={styles.num}>Prior / Scope</th>
                <th className={styles.num}>Reported / Accepted / Held</th>
                <th>Status</th>
                <th>Engineer Decision</th>
              </tr>
            </thead>
            <tbody>
              {visibleClaims.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: '#6b685d' }}>
                    No work claims in this queue.
                  </td>
                </tr>
              ) : (
                visibleClaims.map((c) => {
                  const rep = repMap.get(c.report_id);
                  const remainingUndecided = Math.max(0, c.reported_qty - c.accepted_qty - c.rejected_qty);
                  const isSelfClaim = c.created_by === userId && role !== 'admin';
                  return (
                    <tr key={c.id}>
                      <td>
                        {rep ? (
                          <Link
                            href={`/daily-reports/${rep.id}`}
                            style={{ fontWeight: 800, color: '#111210', textDecoration: 'none' }}
                          >
                            {rep.report_ref}
                          </Link>
                        ) : (
                          c.claim_ref
                        )}
                        <div style={{ fontSize: '0.76rem', color: '#6b685d' }}>
                          {rep ? `${rep.project_code} · ${formatShortDate(rep.service_date)}` : ''}
                        </div>
                      </td>
                      <td>
                        <strong>{c.task_code} · {c.task_title}</strong>
                        <div style={{ fontSize: '0.78rem', color: '#5b5a52' }}>
                          {c.exact_section || c.floor_zone} {c.drawing_ref ? `· ${c.drawing_ref}` : ''}
                        </div>
                        {c.evidence_refs && (
                          <div style={{ fontSize: '0.76rem', color: '#1c4e80' }}>
                            Evidence: {c.evidence_refs}
                          </div>
                        )}
                      </td>
                      <td className={styles.num}>
                        {c.prior_verified_qty} / {c.approved_scope_qty} {c.unit}
                      </td>
                      <td className={styles.num}>
                        <strong>{c.reported_qty}</strong> / {c.accepted_qty} / {c.held_qty} {c.unit}
                      </td>
                      <td>
                        <strong>{CLAIM_STATUS_LABELS[c.claim_status]}</strong>
                        {c.is_rework && (
                          <div style={{ fontSize: '0.75rem', color: '#9a6700' }}>Rework (0 qty)</div>
                        )}
                      </td>
                      <td>
                        {!canVerify ? (
                          <span style={{ fontSize: '0.8rem', color: '#6b685d' }}>Read-only</span>
                        ) : isSelfClaim ? (
                          <span style={{ fontSize: '0.8rem', color: '#b42318', fontWeight: 700 }}>
                            Route to second engineer (D19)
                          </span>
                        ) : tab === 'pending' ? (
                          <form
                            action={action}
                            style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}
                          >
                            <input type="hidden" name="claim_id" value={c.id} />
                            <input
                              type="number"
                              step="0.01"
                              name="accept_qty"
                              defaultValue={remainingUndecided}
                              className={styles.input}
                              title="Accept qty"
                              style={{ width: '68px', padding: '4px 6px' }}
                            />
                            <input
                              type="number"
                              step="0.01"
                              name="hold_qty"
                              defaultValue="0"
                              className={styles.input}
                              title="Hold qty"
                              style={{ width: '58px', padding: '4px 6px' }}
                            />
                            <input
                              name="reason"
                              className={styles.input}
                              placeholder="Reason / evidence note"
                              style={{ width: '140px', padding: '4px 6px' }}
                            />
                            <button
                              type="submit"
                              name="outcome"
                              value="accept"
                              className={`${styles.btnPrimary} ${styles.btnSmall}`}
                              disabled={pending}
                            >
                              Accept
                            </button>
                            <button
                              type="submit"
                              name="outcome"
                              value="partial_accept"
                              className={`${styles.btnOutline} ${styles.btnSmall}`}
                              disabled={pending}
                            >
                              Split / Hold
                            </button>
                            <button
                              type="submit"
                              name="outcome"
                              value="reject"
                              className={`${styles.btnOutline} ${styles.btnSmall}`}
                              disabled={pending}
                            >
                              Reject
                            </button>
                          </form>
                        ) : (
                          <form
                            action={action}
                            style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}
                          >
                            <input type="hidden" name="claim_id" value={c.id} />
                            <input type="hidden" name="outcome" value="correction" />
                            <input
                              type="number"
                              step="0.01"
                              name="signed_correction"
                              placeholder="-1"
                              className={styles.input}
                              style={{ width: '68px', padding: '4px 6px' }}
                              required
                            />
                            <input
                              name="reason"
                              className={styles.input}
                              placeholder="Correction reason (D09)"
                              style={{ width: '150px', padding: '4px 6px' }}
                              required
                            />
                            <button
                              type="submit"
                              className={`${styles.btnOutline} ${styles.btnSmall}`}
                              disabled={pending}
                            >
                              Post Correction
                            </button>
                          </form>
                        )}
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
