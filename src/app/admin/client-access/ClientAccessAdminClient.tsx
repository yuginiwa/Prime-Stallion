'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { formatPhp, formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  PORTAL_ROLE_LABELS,
  PROOF_STATUS_LABELS,
} from '@/domain/client-care';
import {
  createClientDecisionAction,
  createClientMembershipAction,
  publishClientReleaseAction,
  reviewPaymentProofAction,
  updateMembershipStatusAction,
  type ClientCareActionState,
} from '@/lib/client-care/actions';
import type { ClientCareDataset } from '@/lib/client-care/dal';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: ClientCareActionState = { ok: false };

export function ClientAccessAdminClient({
  role,
  dataset,
  todayIso,
}: {
  role: UserRole;
  dataset: ClientCareDataset;
  todayIso: string;
}) {
  const isAdmin = role === 'admin';

  const [memState, memAction, memPending] = useActionState(createClientMembershipAction, INIT_STATE);
  const [updState, updAction, updPending] = useActionState(updateMembershipStatusAction, INIT_STATE);
  const [relState, relAction, relPending] = useActionState(publishClientReleaseAction, INIT_STATE);
  const [decState, decAction, decPending] = useActionState(createClientDecisionAction, INIT_STATE);
  const [prfState, prfAction, prfPending] = useActionState(reviewPaymentProofAction, INIT_STATE);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Client portal access, releases &amp; proof reconciliation</h1>
          <p className={styles.pageSub}>
            Issue unit-scoped client invitations (C01), revoke access immediately (C02), publish
            frozen client snapshots (C03/C04), create versioned decisions (C05–C07), and match
            payment proofs (C08–C11).
          </p>
        </div>

        <div className={styles.actions}>
          {isAdmin && (
            <a href="/api/client-care/export?kind=proofs" className={styles.btnOutline}>
              CSV Payment Proofs
            </a>
          )}
          <Link href="/client" className={styles.btnPrimary}>
            Preview Client Portal ›
          </Link>
        </div>
      </div>

      {!dataset.schemaReady && (
        <div className={styles.statusWarn} role="status">
          <strong>Database migration required:</strong> Run{' '}
          <code>supabase/migrations/014_warranty_client_portal_schema.sql</code> in Supabase SQL
          Editor first.
        </div>
      )}

      {[memState, updState, relState, decState, prfState].map(
        (st, idx) =>
          (st.error || st.ok) && (
            <div key={idx} className={st.error ? styles.statusErr : styles.statusOk}>
              {st.error ?? st.message}
            </div>
          ),
      )}

      {/* 1. Unit-Scoped Client Access & Invitations */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Client portal memberships ({dataset.memberships.length})</h2>
        </div>

        {isAdmin && (
          <form
            action={memAction}
            className={styles.formGrid}
            style={{ marginBottom: '16px', paddingBottom: '16px', borderBottom: '1px solid #d6d4cb' }}
          >
            <label className={styles.field}>
              <span className={styles.label}>Project code</span>
              <input name="project_code" className={styles.input} placeholder="e.g. PS-026" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Project name</span>
              <input name="project_name" className={styles.input} placeholder="Project name" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Assigned unit (C01 strict scope)</span>
              <input name="unit_label" className={styles.input} defaultValue="Main Unit" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Client full name</span>
              <input name="full_name" className={styles.input} placeholder="Owner name" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Verified email</span>
              <input type="email" name="email" className={styles.input} placeholder="owner@example.com" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Portal role</span>
              <select name="portal_role" className={styles.select} defaultValue="owner">
                <option value="owner">Owner</option>
                <option value="co_owner">Co-owner</option>
                <option value="authorized_rep">Authorized representative</option>
                <option value="occupant">Occupant</option>
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Billing access (C11)</span>
              <select name="can_view_billing" className={styles.select} defaultValue="false">
                <option value="false">Hidden (no financial access)</option>
                <option value="true">Allowed (statements &amp; proofs)</option>
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Decision authority</span>
              <select name="can_decide" className={styles.select} defaultValue="true">
                <option value="true">Authorized signer</option>
                <option value="false">Read-only viewer</option>
              </select>
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={memPending}>
                Issue Expiring Unit-Scoped Grant
              </button>
            </div>
          </form>
        )}

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Client &amp; Role</th>
                <th>Project &amp; Unit</th>
                <th>Permissions</th>
                <th>Status</th>
                <th>Governance (C02 / C14)</th>
              </tr>
            </thead>
            <tbody>
              {dataset.memberships.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '18px', color: '#6b685d' }}>
                    No client portal memberships issued yet.
                  </td>
                </tr>
              ) : (
                dataset.memberships.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <strong>{m.full_name}</strong>
                      <div style={{ fontSize: '0.75rem', color: '#6b685d' }}>
                        {m.email} · {PORTAL_ROLE_LABELS[m.portal_role]}
                      </div>
                    </td>
                    <td>
                      {m.project_code} · <strong>{m.unit_label}</strong>
                    </td>
                    <td style={{ fontSize: '0.8rem' }}>
                      Billing: <strong>{m.can_view_billing ? 'Yes' : 'No'}</strong> · Decide:{' '}
                      <strong>{m.can_decide ? 'Yes' : 'No'}</strong>
                    </td>
                    <td style={{ textTransform: 'capitalize' }}>
                      <strong>{m.status}</strong>
                    </td>
                    <td>
                      {isAdmin && m.status === 'active' && (
                        <form action={updAction} style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <input type="hidden" name="membership_id" value={m.id} />
                          <button
                            type="submit"
                            name="status"
                            value="revoked"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            disabled={updPending}
                          >
                            Revoke (C02)
                          </button>
                          <button
                            type="submit"
                            name="status"
                            value="transferred"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            disabled={updPending}
                          >
                            Transfer Owner (C14)
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Publish Frozen Client Release (C03 / C04) */}
      {isAdmin && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Publish approved client update or document (C03 / C04)</h2>
          </div>
          <form action={relAction} className={styles.formGrid}>
            <label className={styles.field}>
              <span className={styles.label}>Project code</span>
              <input name="project_code" className={styles.input} placeholder="e.g. PS-026" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Unit label</span>
              <input name="unit_label" className={styles.input} defaultValue="Main Unit" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Release type</span>
              <select name="release_kind" className={styles.select} defaultValue="progress_update">
                <option value="progress_update">Progress update</option>
                <option value="drawing">Approved drawing release</option>
                <option value="turnover_doc">Turnover document</option>
                <option value="service_report">Service report</option>
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Cutoff date</span>
              <input type="date" name="cutoff_date" className={styles.input} defaultValue={todayIso} />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Verified % (optional)</span>
              <input type="number" step="0.1" name="verified_pct" className={styles.input} placeholder="42" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Planned % (optional)</span>
              <input type="number" step="0.1" name="planned_pct" className={styles.input} placeholder="50" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Agreed finish</span>
              <input type="date" name="agreed_finish_date" className={styles.input} />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Forecast finish</span>
              <input type="date" name="forecast_finish_date" className={styles.input} />
            </label>
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Release title</span>
              <input name="title" className={styles.input} placeholder="Weekly Progress Update" required />
            </label>
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Client-safe summary (internal notes excluded)</span>
              <textarea name="client_summary" rows={2} className={styles.textarea} required />
            </label>
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>What comes next</span>
              <input name="next_steps" className={styles.input} />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={relPending}>
                Approve &amp; Release Frozen Snapshot
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 3. Publish Versioned Client Decision (C05 / C06 / C07) */}
      {isAdmin && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Publish client decision item (C05–C07)</h2>
          </div>
          <form action={decAction} className={styles.formGrid}>
            <label className={styles.field}>
              <span className={styles.label}>Project code</span>
              <input name="project_code" className={styles.input} placeholder="e.g. PS-026" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Unit label</span>
              <input name="unit_label" className={styles.input} defaultValue="Main Unit" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Type</span>
              <select name="decision_type" className={styles.select} defaultValue="selection">
                <option value="selection">Finish / material selection</option>
                <option value="optional_addition">Optional paid addition</option>
                <option value="drawing_ack">Drawing acknowledgment</option>
                <option value="change_request">Client change assessment</option>
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Required co-owner quorum (C06)</span>
              <input type="number" min="1" name="required_quorum" className={styles.input} defaultValue="1" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Decision title</span>
              <input name="title" className={styles.input} placeholder="e.g. Ground-floor tile selection" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Options (comma-separated)</span>
              <input name="options_csv" className={styles.input} placeholder="Finish A, Finish B" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Price effect PHP (blank = Under assessment)</span>
              <input name="price_impact_php" className={styles.input} placeholder="Optional" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Due date</span>
              <input type="date" name="due_date" className={styles.input} />
            </label>
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Plain-language question</span>
              <input name="question_text" className={styles.input} required />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={decPending}>
                Publish Decision
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 4. Finance Payment Proof Matching Queue (C08 / C09 / C10) */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Finance payment proof reconciliation ({dataset.paymentProofs.length})</h2>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Proof &amp; Billing</th>
                <th>Date &amp; Bank Ref</th>
                <th className={styles.num}>Claimed</th>
                <th>Status</th>
                <th>Finance Action (C09 / C10)</th>
              </tr>
            </thead>
            <tbody>
              {dataset.paymentProofs.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '18px', color: '#6b685d' }}>
                    No client payment proofs awaiting Finance reconciliation.
                  </td>
                </tr>
              ) : (
                dataset.paymentProofs.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.proof_ref}</strong> · {p.billing_ref}
                      <div style={{ fontSize: '0.75rem', color: '#6b685d' }}>
                        {p.project_code} ({p.unit_label})
                      </div>
                    </td>
                    <td>
                      {formatShortDate(p.payment_date)} · {p.bank_reference}
                    </td>
                    <td className={styles.num}>{formatPhp(p.claimed_amount_cents)}</td>
                    <td>
                      <strong>{PROOF_STATUS_LABELS[p.status]}</strong>
                    </td>
                    <td>
                      {isAdmin && (
                        <form action={prfAction} style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <input type="hidden" name="proof_id" value={p.id} />
                          <input
                            name="matched_amount_php"
                            className={styles.input}
                            defaultValue={(p.claimed_amount_cents / 100).toFixed(2)}
                            style={{ width: '92px', padding: '4px 6px' }}
                          />
                          <input
                            name="finance_note"
                            className={styles.input}
                            placeholder="Bank match note"
                            style={{ width: '130px', padding: '4px 6px' }}
                          />
                          <button
                            type="submit"
                            name="status"
                            value="matched"
                            className={`${styles.btnPrimary} ${styles.btnSmall}`}
                            disabled={prfPending}
                          >
                            Confirm
                          </button>
                          <button
                            type="submit"
                            name="status"
                            value="unmatched"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            disabled={prfPending}
                          >
                            Unmatched
                          </button>
                          <button
                            type="submit"
                            name="status"
                            value="reversed"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            disabled={prfPending}
                          >
                            Returned Cheque
                          </button>
                        </form>
                      )}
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
