'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatPhp, formatShortDate } from '@/domain/cashflow';
import {
  CASE_STATUS_LABELS,
  COVERAGE_OUTCOME_LABELS,
  type AsCaseIssueRow,
  type AsCaseRow,
  type AsWorkOrderRow,
  type CpMessageRow,
} from '@/domain/client-care';
import {
  postClientMessageAction,
  respondCaseResolutionAction,
  type ClientCareActionState,
} from '@/lib/client-care/actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: ClientCareActionState = { ok: false };

export function ClientCaseTimelineClient({
  serviceCase,
  issues,
  workOrders,
  messages,
}: {
  serviceCase: AsCaseRow;
  issues: AsCaseIssueRow[];
  workOrders: AsWorkOrderRow[];
  messages: CpMessageRow[];
}) {
  const [resState, resAction, resPending] = useActionState(respondCaseResolutionAction, INIT_STATE);
  const [msgState, msgAction, msgPending] = useActionState(postClientMessageAction, INIT_STATE);
  const [msgKey] = useState(() => `cmsg-${Date.now()}`);

  const latestWo = workOrders[0] ?? null;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link href="/client" style={{ fontSize: '0.84rem', color: '#5b5a52' }}>
            ‹ Back to Client Home
          </Link>
          <h1 style={{ marginTop: '6px' }}>
            {serviceCase.case_ref} · {serviceCase.title}
          </h1>
          <p className={styles.pageSub}>
            {serviceCase.project_code} · {serviceCase.unit_label} ·{' '}
            {serviceCase.room_area || serviceCase.category}
          </p>
        </div>

        <div className={styles.actions}>
          <a
            href={`/api/client-care/forms/service-request?id=${serviceCase.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Download Intake Record
          </a>
          {latestWo && (
            <a
              href={`/api/client-care/forms/visit-record?id=${latestWo.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.btnOutline}
            >
              Download Visit Report
            </a>
          )}
        </div>
      </div>

      {resState.error && <div className={styles.statusErr}>{resState.error}</div>}
      {resState.ok && <div className={styles.statusOk}>{resState.message}</div>}
      {msgState.error && <div className={styles.statusErr}>{msgState.error}</div>}
      {msgState.ok && <div className={styles.statusOk}>{msgState.message}</div>}

      {/* What Happens Next Headline */}
      <section className={`${styles.panel} ${styles.panelDark}`}>
        <span className={styles.kpiLabel}>Current status &amp; what happens next</span>
        <strong className={styles.kpiValue} style={{ fontSize: '1.3rem' }}>
          {CASE_STATUS_LABELS[serviceCase.status]}
        </strong>
        <p style={{ margin: '8px 0 0', opacity: 0.9, fontSize: '0.88rem' }}>
          Coordinator: <strong>{serviceCase.coordinator_name || 'Prime Stallion Client Care'}</strong>{' '}
          · Next promised update:{' '}
          <strong>
            {serviceCase.next_client_update_due
              ? formatShortDate(serviceCase.next_client_update_due)
              : 'Being scheduled'}
          </strong>
        </p>
      </section>

      {/* Client Confirmation Prompt when work completed (W14) */}
      {(serviceCase.status === 'please_confirm' || serviceCase.status === 'closed') && (
        <section className={styles.panel} style={{ borderColor: '#c5a14d' }}>
          <div className={styles.panelHead}>
            <h2>
              {serviceCase.status === 'closed'
                ? 'Case closed — need to report a recurrence?'
                : 'Please confirm resolution (W14)'}
            </h2>
          </div>
          <p className={styles.pageSub}>
            Visit acknowledgment confirms our team visited — confirming resolution below is a
            separate decision.
          </p>
          <form action={resAction} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input type="hidden" name="case_id" value={serviceCase.id} />
            {serviceCase.status !== 'closed' ? (
              <>
                <button
                  type="submit"
                  name="resolution_decision"
                  value="resolved"
                  className={styles.btnPrimary}
                  disabled={resPending}
                >
                  Resolved
                </button>
                <button
                  type="submit"
                  name="resolution_decision"
                  value="still_an_issue"
                  className={styles.btnOutline}
                  disabled={resPending}
                >
                  Still an issue
                </button>
              </>
            ) : (
              <>
                <input
                  name="reason"
                  className={styles.input}
                  placeholder="Describe the recurring issue"
                  style={{ maxWidth: '300px' }}
                />
                <button
                  type="submit"
                  name="resolution_decision"
                  value="reopen_recurrence"
                  className={styles.btnOutline}
                  disabled={resPending}
                >
                  Report Recurrence (W15)
                </button>
              </>
            )}
          </form>
        </section>
      )}

      {/* Coverage & Scope Summary */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Reviewed items ({issues.length})</h2>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Item</th>
                <th>Coverage Review</th>
                <th>Client Charge</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {issues.map((iss) => (
                <tr key={iss.id}>
                  <td>
                    <strong>{iss.title}</strong>
                    {iss.coverage_basis && (
                      <div style={{ fontSize: '0.78rem', color: '#5b5a52' }}>{iss.coverage_basis}</div>
                    )}
                  </td>
                  <td>{COVERAGE_OUTCOME_LABELS[iss.coverage_outcome]}</td>
                  <td>
                    <strong>{formatPhp(iss.client_charge_cents)}</strong>
                    {iss.optional_paid_cents > 0 && (
                      <div style={{ fontSize: '0.75rem', color: '#6e5316' }}>
                        Optional: {iss.optional_paid_title} ({formatPhp(iss.optional_paid_cents)}) — {iss.optional_paid_status}
                      </div>
                    )}
                  </td>
                  <td style={{ textTransform: 'capitalize' }}>{iss.issue_status.replace('_', ' ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Appointments */}
      {workOrders.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Scheduled &amp; completed visits ({workOrders.length})</h2>
          </div>
          <div style={{ display: 'grid', gap: '8px' }}>
            {workOrders.map((wo) => (
              <div
                key={wo.id}
                style={{
                  padding: '10px 12px',
                  border: '1px solid #d6d4cb',
                  borderRadius: '8px',
                }}
              >
                <strong>
                  {formatShortDate(wo.slot_date)} · {wo.slot_window} (Manila)
                </strong>{' '}
                — {wo.assigned_tech_name} ({wo.visit_type}) ·{' '}
                <strong style={{ textTransform: 'capitalize' }}>{wo.appointment_status}</strong>
                {wo.client_visible_notes && (
                  <p style={{ margin: '6px 0 0', fontSize: '0.86rem' }}>{wo.client_visible_notes}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Client-Visible Activity & Reply */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Messages ({messages.length})</h2>
        </div>

        <div style={{ display: 'grid', gap: '8px', marginBottom: '12px' }}>
          {messages.length === 0 ? (
            <p className={styles.pageSub}>No messages yet. Ask a question or add information below.</p>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  background: '#f6f5f0',
                  border: '1px solid #d6d4cb',
                }}
              >
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#5b5a52' }}>
                  {m.sender_name}
                </div>
                <div style={{ marginTop: '4px' }}>{m.body}</div>
              </div>
            ))
          )}
        </div>

        <form action={msgAction} className={styles.formGrid}>
          <input type="hidden" name="project_code" value={serviceCase.project_code} />
          <input type="hidden" name="unit_label" value={serviceCase.unit_label} />
          <input type="hidden" name="case_id" value={serviceCase.id} />
          <input type="hidden" name="visibility" value="client_visible" />
          <input type="hidden" name="idempotency_key" value={msgKey} />
          <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
            <span className={styles.label}>Send a reply or request another visit window</span>
            <textarea name="body" rows={2} className={styles.textarea} required />
          </label>
          <div style={{ gridColumn: '1 / -1' }}>
            <button type="submit" className={styles.btnPrimary} disabled={msgPending}>
              Send Reply
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
