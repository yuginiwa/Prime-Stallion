'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatPhp, formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  CASE_STATUS_LABELS,
  COVERAGE_OUTCOME_LABELS,
  buildServiceEvidenceFilename,
  type AsCaseIssueRow,
  type AsCaseRow,
  type AsEvidenceRow,
  type AsWorkOrderRow,
  type CpMessageRow,
} from '@/domain/client-care';
import {
  acknowledgeUrgentCaseAction,
  addCaseIssueAction,
  postClientMessageAction,
  recordCoverageDecisionAction,
  respondCaseResolutionAction,
  type ClientCareActionState,
} from '@/lib/client-care/actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: ClientCareActionState = { ok: false };

export function CaseDetailClient({
  userId,
  role,
  serviceCase,
  issues,
  workOrders,
  messages,
  evidence,
}: {
  userId: string;
  role: UserRole;
  serviceCase: AsCaseRow;
  issues: AsCaseIssueRow[];
  workOrders: AsWorkOrderRow[];
  messages: CpMessageRow[];
  evidence: AsEvidenceRow[];
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';
  const [showAddIssue, setShowAddIssue] = useState(false);

  const [ackState, ackAction, ackPending] = useActionState(acknowledgeUrgentCaseAction, INIT_STATE);
  const [addIssState, addIssAction, addIssPending] = useActionState(addCaseIssueAction, INIT_STATE);
  const [covState, covAction, covPending] = useActionState(recordCoverageDecisionAction, INIT_STATE);
  const [resState, resAction, resPending] = useActionState(respondCaseResolutionAction, INIT_STATE);
  const [msgState, msgAction, msgPending] = useActionState(postClientMessageAction, INIT_STATE);

  const openIssueCount = issues.filter(
    (i) => i.issue_status !== 'resolved' && i.issue_status !== 'cancelled',
  ).length;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link href="/after-sales" style={{ fontSize: '0.84rem', color: '#5b5a52' }}>
            ‹ Back to After-Sales Queue
          </Link>
          <h1 style={{ marginTop: '6px' }}>
            {serviceCase.case_ref} · {serviceCase.title}
          </h1>
          <p className={styles.pageSub}>
            {serviceCase.project_code} · {serviceCase.project_name} ({serviceCase.unit_label}) ·{' '}
            {serviceCase.room_area || serviceCase.category} · Received{' '}
            {formatShortDate(serviceCase.received_at.slice(0, 10))} via {serviceCase.intake_channel}
          </p>
        </div>

        <div className={styles.actions}>
          <a
            href={`/api/client-care/forms/service-request?id=${serviceCase.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Print Form 03 Intake
          </a>
          <Link href={`/client/cases/${serviceCase.id}`} className={styles.btnOutline}>
            Client Preview ›
          </Link>
          <Link href="/after-sales/calendar" className={styles.btnPrimary}>
            Schedule Visit ›
          </Link>
        </div>
      </div>

      {serviceCase.is_urgent && !serviceCase.urgent_acknowledged_at && canEdit && (
        <div className={styles.statusErr} role="alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <span>
            <strong>URGENT DANGER FLAG (W03):</strong> Acknowledge live handoff immediately.
          </span>
          <form action={ackAction}>
            <input type="hidden" name="case_id" value={serviceCase.id} />
            <button type="submit" className={styles.btnPrimary} disabled={ackPending}>
              Confirm Live Escalation Handoff
            </button>
          </form>
        </div>
      )}

      {[ackState, addIssState, covState, resState, msgState].map(
        (st, idx) =>
          (st.error || st.ok) && (
            <div key={idx} className={st.error ? styles.statusErr : styles.statusOk}>
              {st.error ?? st.message}
            </div>
          ),
      )}

      {/* KPI Strip */}
      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Client status</span>
          <strong className={styles.kpiValue}>{CASE_STATUS_LABELS[serviceCase.status]}</strong>
          <span className={styles.kpiHint}>
            Coordinator: {serviceCase.coordinator_name || 'Unassigned'}
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Issue lines (W18)</span>
          <strong className={styles.kpiValue}>
            {openIssueCount} open / {issues.length}
          </strong>
          <span className={styles.kpiHint}>Case stays open until every issue resolves</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Scheduled / completed visits</span>
          <strong className={styles.kpiValue}>{workOrders.length}</strong>
          <span className={styles.kpiHint}>
            {serviceCase.linked_punch_ref
              ? `Linked Punch: ${serviceCase.linked_punch_ref} (W04)`
              : 'Standalone service case'}
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Client resolution</span>
          <strong className={styles.kpiValue} style={{ textTransform: 'capitalize' }}>
            {serviceCase.client_resolution_status.replaceAll('_', ' ')}
          </strong>
          <span className={styles.kpiHint}>
            Next update:{' '}
            {serviceCase.next_client_update_due
              ? formatShortDate(serviceCase.next_client_update_due)
              : 'Not set'}
          </span>
        </article>
      </section>

      {/* Reported Details */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Reported concern &amp; access details</h2>
        </div>
        <p style={{ marginTop: 0 }}>{serviceCase.description}</p>
        <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', fontSize: '0.84rem', color: '#5b5a52' }}>
          <span>
            <strong>Reporter:</strong> {serviceCase.reporter_name} ({serviceCase.reporter_relationship})
          </span>
          <span>
            <strong>Contact:</strong> {serviceCase.preferred_contact || '—'}
          </span>
          <span>
            <strong>Authorized access person:</strong> {serviceCase.access_authorized_person || '—'}
          </span>
          {serviceCase.restricted_access_notes && (
            <span>
              <strong>Restricted entry note (staff only):</strong> {serviceCase.restricted_access_notes}
            </span>
          )}
        </div>
      </section>

      {/* Issue Lines & Coverage Decisions */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Issues &amp; coverage decisions ({issues.length})</h2>
          {canEdit && (
            <button
              type="button"
              className={`${styles.btnOutline} ${styles.btnSmall}`}
              onClick={() => setShowAddIssue((v) => !v)}
            >
              {showAddIssue ? 'Close' : '+ Add Issue Line'}
            </button>
          )}
        </div>

        {showAddIssue && canEdit && (
          <form
            action={async (fd) => {
              await addIssAction(fd);
              setShowAddIssue(false);
            }}
            className={styles.formGrid}
            style={{ marginBottom: '16px', paddingBottom: '16px', borderBottom: '1px solid #d6d4cb' }}
          >
            <input type="hidden" name="case_id" value={serviceCase.id} />
            <label className={styles.field}>
              <span className={styles.label}>Issue title</span>
              <input name="title" className={styles.input} placeholder="e.g. Second hinge alignment" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Component / room ref</span>
              <input name="component_ref" className={styles.input} placeholder="CAB-K02" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Next owner</span>
              <input name="next_owner_name" className={styles.input} placeholder="Trade lead" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Target due date</span>
              <input type="date" name="next_due_date" className={styles.input} />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={addIssPending}>
                Save Issue Line
              </button>
            </div>
          </form>
        )}

        <div style={{ display: 'grid', gap: '14px' }}>
          {issues.map((iss) => {
            const isSameFirstReviewer = iss.first_reviewer_id === userId;
            return (
              <article
                key={iss.id}
                style={{
                  border: '1px solid #d6d4cb',
                  borderRadius: '10px',
                  padding: '14px',
                  background: '#faf9f5',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                  <div>
                    <strong>
                      #{iss.line_no} · {iss.title}
                    </strong>{' '}
                    <span style={{ fontSize: '0.8rem', color: '#5b5a52' }}>
                      ({iss.component_ref || 'General'})
                    </span>
                  </div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                    {COVERAGE_OUTCOME_LABELS[iss.coverage_outcome]} · Status: {iss.issue_status}
                  </div>
                </div>

                {iss.optional_paid_cents > 0 && (
                  <div style={{ fontSize: '0.82rem', marginBottom: '8px', color: '#6e5316' }}>
                    <strong>Mixed scope (W09):</strong> Covered scope client charge ={' '}
                    <strong>₱0.00</strong> · Optional paid item:{' '}
                    <strong>
                      {iss.optional_paid_title} ({formatPhp(iss.optional_paid_cents)})
                    </strong>{' '}
                    — {iss.optional_paid_status}
                  </div>
                )}

                {canEdit && (
                  <form action={covAction} className={styles.formGrid}>
                    <input type="hidden" name="issue_id" value={iss.id} />
                    <input type="hidden" name="case_id" value={serviceCase.id} />
                    <label className={styles.field}>
                      <span className={styles.label}>Coverage outcome</span>
                      <select
                        name="coverage_outcome"
                        className={styles.select}
                        defaultValue={iss.coverage_outcome}
                      >
                        <option value="under_review">Under review</option>
                        <option value="covered_ps">Covered by Prime Stallion (₱0)</option>
                        <option value="manufacturer_referral">Manufacturer / subcon referral</option>
                        <option value="mixed_scope">Mixed scope (covered + optional paid)</option>
                        <option value="paid_service_offered">Paid service offered</option>
                        <option value="goodwill">Goodwill assistance (₱0)</option>
                        <option value="disputed" disabled={isSameFirstReviewer}>
                          Disputed — second review (W13){isSameFirstReviewer ? ' [need 2nd reviewer]' : ''}
                        </option>
                      </select>
                    </label>
                    <label className={styles.field}>
                      <span className={styles.label}>Payer</span>
                      <select name="payer" className={styles.select} defaultValue={iss.payer}>
                        <option value="tbd">TBD</option>
                        <option value="prime_stallion">Prime Stallion</option>
                        <option value="manufacturer">Manufacturer / Vendor</option>
                        <option value="client">Client (after approval)</option>
                        <option value="mixed">Mixed</option>
                      </select>
                    </label>
                    <label className={styles.field}>
                      <span className={styles.label}>Issue status</span>
                      <select
                        name="issue_status"
                        className={styles.select}
                        defaultValue={iss.issue_status}
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In progress</option>
                        <option value="awaiting_parts">Awaiting parts (W10)</option>
                        <option value="pending_client">Pending client decision</option>
                        <option value="resolved">Resolved</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </label>
                    <label className={styles.field}>
                      <span className={styles.label}>Supporting doc / clause ref</span>
                      <input
                        name="supporting_doc_ref"
                        className={styles.input}
                        defaultValue={iss.supporting_doc_ref}
                        placeholder="WTY-2027-K01 Cl. 2"
                      />
                    </label>
                    <label className={styles.field}>
                      <span className={styles.label}>Optional paid item (W09)</span>
                      <input
                        name="optional_paid_title"
                        className={styles.input}
                        defaultValue={iss.optional_paid_title}
                        placeholder="e.g. Drawer organizer"
                      />
                    </label>
                    <label className={styles.field}>
                      <span className={styles.label}>Optional paid PHP</span>
                      <input
                        name="optional_paid_php"
                        className={styles.input}
                        defaultValue={iss.optional_paid_cents > 0 ? (iss.optional_paid_cents / 100).toFixed(2) : ''}
                        placeholder="0.00"
                      />
                    </label>
                    <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
                      <span className={styles.label}>Client-readable decision basis</span>
                      <input
                        name="coverage_basis"
                        className={styles.input}
                        defaultValue={iss.coverage_basis}
                        placeholder="Explain decision based on signed terms"
                      />
                    </label>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <button
                        type="submit"
                        className={`${styles.btnPrimary} ${styles.btnSmall}`}
                        disabled={covPending}
                      >
                        Save Coverage &amp; Issue Status
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Visits & Work Orders */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Visits &amp; work orders ({workOrders.length})</h2>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Work Order</th>
                <th>Type &amp; Tech</th>
                <th>Manila Slot</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {workOrders.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '18px', color: '#6b685d' }}>
                    No visits booked yet. Use <strong>Schedule Visit</strong> above.
                  </td>
                </tr>
              ) : (
                workOrders.map((wo) => (
                  <tr key={wo.id}>
                    <td>
                      <strong>{wo.wo_ref}</strong>
                    </td>
                    <td>
                      {wo.visit_type} · {wo.assigned_tech_name}
                    </td>
                    <td>
                      {formatShortDate(wo.slot_date)} ({wo.slot_window})
                    </td>
                    <td style={{ textTransform: 'capitalize' }}>{wo.appointment_status}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <Link
                          href={`/service/work-orders/${wo.id}`}
                          className={`${styles.btnOutline} ${styles.btnSmall}`}
                        >
                          Tech View
                        </Link>
                        <a
                          href={`/api/client-care/forms/visit-record?id=${wo.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${styles.btnOutline} ${styles.btnSmall}`}
                        >
                          Form 04 PDF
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

      {/* Evidence Register */}
      {evidence.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Case evidence ({evidence.length})</h2>
          </div>
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px', fontSize: '0.84rem' }}>
            {evidence.map((ev, i) => (
              <li key={ev.id}>
                <strong>{ev.evidence_ref}</strong> ({ev.category}) — {ev.caption}{' '}
                <code style={{ fontSize: '0.75rem' }}>
                  {buildServiceEvidenceFilename({
                    projectCode: serviceCase.project_code,
                    caseRef: serviceCase.case_ref,
                    roomCode: ev.room_code,
                    category: ev.category,
                    seqNo: i + 1,
                  })}
                </code>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Resolution, Administrative Closure & Recurrence (W14, W15, W18) */}
      {canEdit && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Closure &amp; recurrence controls (W14 / W15 / W18)</h2>
          </div>
          <form action={resAction} className={styles.formGrid}>
            <input type="hidden" name="case_id" value={serviceCase.id} />
            <label className={styles.field}>
              <span className={styles.label}>Contact attempts (for unconfirmed close)</span>
              <input type="number" min="0" name="contact_attempts" className={styles.input} defaultValue="0" />
            </label>
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Closure or recurrence reason</span>
              <input name="reason" className={styles.input} placeholder="Required for unconfirmed close or recurrence" />
            </label>
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="submit"
                name="resolution_decision"
                value="resolved"
                className={styles.btnPrimary}
                disabled={resPending}
              >
                Close (Client Confirmed Resolved)
              </button>
              {isAdmin && (
                <button
                  type="submit"
                  name="resolution_decision"
                  value="admin_unconfirmed"
                  className={styles.btnOutline}
                  disabled={resPending}
                >
                  Close Without Client Confirmation (W14)
                </button>
              )}
              <button
                type="submit"
                name="resolution_decision"
                value="reopen_recurrence"
                className={styles.btnOutline}
                disabled={resPending}
              >
                Reopen as Recurrence (W15)
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Case Messages */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Messages &amp; internal staff notes ({messages.length})</h2>
        </div>
        <div style={{ display: 'grid', gap: '8px', marginBottom: '14px' }}>
          {messages.length === 0 ? (
            <p className={styles.pageSub}>No messages posted yet.</p>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  background: m.visibility === 'internal_only' ? '#fdf6e7' : '#f4f4f1',
                  border: '1px solid #d6d4cb',
                }}
              >
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#5b5a52' }}>
                  {m.sender_name} · {m.visibility === 'internal_only' ? 'INTERNAL ONLY (hidden from client)' : 'Client-visible'}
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
          <label className={styles.field}>
            <span className={styles.label}>Visibility</span>
            <select name="visibility" className={styles.select} defaultValue="client_visible">
              <option value="client_visible">Client-visible update</option>
              {canEdit && <option value="internal_only">Internal staff note (C03 private)</option>}
            </select>
          </label>
          <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
            <span className={styles.label}>Message</span>
            <textarea name="body" rows={2} className={styles.textarea} required />
          </label>
          <div style={{ gridColumn: '1 / -1' }}>
            <button type="submit" className={styles.btnPrimary} disabled={msgPending}>
              Post Message
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
