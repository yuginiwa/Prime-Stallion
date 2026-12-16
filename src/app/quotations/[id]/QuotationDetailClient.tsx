'use client';

import Link from 'next/link';
import { useActionState, useMemo, useState, useTransition } from 'react';
import { formatPhp, type UserRole } from '@/domain/cashflow';
import { numberToHundredths } from '@/domain/estimates';
import {
  QUOTATION_PROJECT_TYPES,
  QUOTATION_STATUS_LABELS,
  buildClientQuotationDoc,
  canConfirmRevision,
  formatQuotationUnit,
  generateQuotationMessage,
  type QuotationStatus,
} from '@/domain/quotations';
import type { QuotationDetailDataset } from '@/lib/quotations/dal';
import {
  convertSignedQuotationToProjectAction,
  recordClientConfirmationAction,
  recordQuotationDeliveryAction,
  updateQuotationDispositionAction,
  type QuotationActionResult,
} from '../actions';
import { QuotationEditorClient } from '../new/QuotationEditorClient';
import styles from '@/app/estimates/estimates.module.css';

const initialResult: QuotationActionResult = { ok: false, message: '' };

export function QuotationDetailClient({
  role,
  detail,
}: {
  role: UserRole;
  detail: QuotationDetailDataset;
}) {
  const {
    quotation,
    ownerName,
    revisions,
    linesByRevision,
    milestonesByRevision,
    events,
    templates,
    actorNames,
    todayIso,
  } = detail;

  const canEdit = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';

  const [activeRevId, setActiveRevId] = useState(revisions[0]?.id ?? '');
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dispMsg, setDispMsg] = useState('');
  const [isUpdatingDisp, startDisp] = useTransition();

  const activeRevision = revisions.find((r) => r.id === activeRevId) ?? revisions[0];
  const activeLines = useMemo(
    () => (activeRevision ? linesByRevision[activeRevision.id] ?? [] : []),
    [activeRevision, linesByRevision],
  );
  const activeMilestones = useMemo(
    () => (activeRevision ? milestonesByRevision[activeRevision.id] ?? [] : []),
    [activeRevision, milestonesByRevision],
  );

  const [deliveryState, deliveryAction, deliveryPending] = useActionState(
    recordQuotationDeliveryAction,
    initialResult,
  );
  const [confirmState, confirmAction, confirmPending] = useActionState(
    recordClientConfirmationAction,
    initialResult,
  );
  const [convertState, convertAction, convertPending] = useActionState(
    convertSignedQuotationToProjectAction,
    initialResult,
  );

  const prevRevision = useMemo(() => {
    if (!activeRevision) return null;
    return revisions.find((r) => r.revision_no === activeRevision.revision_no - 1) ?? null;
  }, [activeRevision, revisions]);

  const clientDoc = useMemo(() => {
    if (!activeRevision) return null;
    return buildClientQuotationDoc({
      quotation,
      revision: activeRevision,
      lines: activeLines,
      milestones: activeMilestones,
      todayIso,
    });
  }, [quotation, activeRevision, activeLines, activeMilestones, todayIso]);

  const msgResult = useMemo(
    () => (clientDoc ? generateQuotationMessage(clientDoc) : null),
    [clientDoc],
  );

  const confirmGuard = activeRevision ? canConfirmRevision(activeRevision, todayIso) : null;

  if (editing && activeRevision) {
    return (
      <>
        <div style={{ marginBottom: '12px' }}>
          <button
            type="button"
            className={styles.btnOutline}
            onClick={() => setEditing(false)}
          >
            ‹ Cancel editing &amp; return to {quotation.quotation_no}
          </button>
        </div>
        <QuotationEditorClient
          role={role}
          templates={templates}
          importableEstimates={[]}
          todayIso={todayIso}
          existingQuotation={{
            quotationId: quotation.id,
            revisionId: activeRevision.id,
            versionLock: activeRevision.version_lock,
            revisionStatus: activeRevision.status,
            clientName: quotation.client_name,
            clientContact: quotation.client_contact,
            clientEmail: quotation.client_email,
            projectName: quotation.project_name,
            projectType: quotation.project_type,
            municipality: quotation.municipality,
            province: quotation.province,
            isRestricted: quotation.is_restricted,
            finishLabel: activeRevision.finish_label,
            scopeHeadline: activeRevision.scope_headline,
            drawingRefs: activeRevision.drawing_refs,
            measurementNotes: activeRevision.measurement_notes,
            exclusionsText: activeRevision.exclusions_text,
            itemsToConfirm: activeRevision.items_to_confirm,
            decisionsList: activeRevision.decisions_list,
            durationText: activeRevision.duration_text,
            validUntil: activeRevision.valid_until ?? '',
            taxMode: activeRevision.tax_mode,
            taxWording: activeRevision.tax_wording,
            paymentMode: activeRevision.payment_mode,
            retentionPct: activeRevision.retention_pct,
            discountCents: activeRevision.discount_cents,
            discountApproved: activeRevision.discount_approved,
            discountReason: activeRevision.discount_reason,
            adjustmentCents: activeRevision.adjustment_cents,
            adjustmentReason: activeRevision.adjustment_reason,
            internalNotes: activeRevision.internal_notes,
            lines: activeLines.map((l) => ({
              id: l.id,
              lineCode: l.line_code,
              parentLineCode: l.parent_line_code,
              replacesLineCode: l.replaces_line_code,
              scopeGroup: l.scope_group,
              description: l.description,
              participation: l.participation,
              isSelected: l.is_selected,
              optionGroup: l.option_group,
              priceBasis: l.price_basis,
              quantityHundredths: numberToHundredths(l.quantity),
              unit: l.unit,
              deductionHundredths: numberToHundredths(l.deduction_qty),
              rateCents: l.rate_cents,
              visibility: l.visibility,
              measurementRef: l.measurement_ref,
              suppliedBy: l.supplied_by,
              overrideNote: l.override_note,
              internalNote: l.internal_note,
            })),
            milestones: activeMilestones.map((m) => ({
              id: m.id,
              name: m.name,
              triggerEvent: m.trigger_event,
              evidence: m.evidence,
              shareBasisPoints: m.share_pct != null ? Math.round(m.share_pct * 100) : 0,
              fixedAmountCents: m.fixed_amount_cents ?? 0,
              paymentWindow: m.payment_window,
            })),
          }}
        />
      </>
    );
  }

  const pdfDetailedHref = activeRevision
    ? `/api/quotations/${quotation.id}/revisions/R${String(activeRevision.revision_no).padStart(2, '0')}/pdf`
    : '#';
  const pdfSummaryHref = `${pdfDetailedHref}?format=summary`;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link href="/quotations" className={styles.kpiHint} style={{ textDecoration: 'underline' }}>
            ‹ All quotations
          </Link>
          <h1 style={{ marginTop: '4px' }}>
            {quotation.quotation_no} · {quotation.project_name}
          </h1>
          <p className={styles.pageSub}>
            {quotation.client_name || 'Client'}
            {quotation.municipality ? ` · ${quotation.municipality}` : ''}
            {quotation.province ? `, ${quotation.province}` : ''} ·{' '}
            {QUOTATION_PROJECT_TYPES[quotation.project_type]} · Owner: {ownerName}
          </p>
        </div>

        <div className={styles.actions}>
          {canEdit && activeRevision && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => setEditing(true)}
            >
              {['draft', 'changes_requested'].includes(activeRevision.status)
                ? 'Edit Working Draft'
                : 'Create New Revision (R02+)'}
            </button>
          )}
          <Link href={`/quotations/${quotation.id}/review`} className={styles.btnOutline}>
            Review &amp; Approval
          </Link>
          <a
            href={pdfDetailedHref}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnDark}
          >
            3-Page Proposal PDF ↗
          </a>
          <a
            href={pdfSummaryHref}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            1-Page Summary ↗
          </a>
        </div>
      </div>

      {[deliveryState, confirmState, convertState]
        .filter((s) => s.message)
        .map((s, i) => (
          <div key={i} className={s.ok ? styles.statusOk : styles.statusErr} role="status">
            {s.message}
          </div>
        ))}
      {dispMsg && (
        <div className={styles.statusOk} role="status">
          {dispMsg}
        </div>
      )}

      {/* Revision Switcher */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <div className={styles.scenarioTabs}>
            {revisions.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`${styles.scenarioTab} ${
                  r.id === activeRevision?.id ? styles.scenarioTabActive : ''
                }`}
                onClick={() => setActiveRevId(r.id)}
              >
                R{String(r.revision_no).padStart(2, '0')} · {QUOTATION_STATUS_LABELS[r.status]}
              </button>
            ))}
          </div>
          {quotation.linked_project_id && (
            <Link
              href={`/cashflow/projects/${quotation.linked_project_id}`}
              className={`${styles.btnPrimary} ${styles.btnSmall}`}
            >
              Open Cash Flow Project ({quotation.contract_ref}) ›
            </Link>
          )}
        </div>

        {prevRevision && activeRevision && (
          <div className={styles.statusWarn}>
            <strong>
              Revision diff vs R{String(prevRevision.revision_no).padStart(2, '0')}:
            </strong>{' '}
            {formatPhp(prevRevision.selected_total_cents, { wholeOnly: true })} →{' '}
            {formatPhp(activeRevision.selected_total_cents, { wholeOnly: true })} (
            <strong>
              {formatPhp(
                activeRevision.selected_total_cents - prevRevision.selected_total_cents,
                { signed: true, wholeOnly: true },
              )}
            </strong>
            )
            {activeRevision.change_reason ? ` · ${activeRevision.change_reason}` : ''}
          </div>
        )}
      </section>

      {activeRevision && clientDoc && (
        <div className={styles.splitLayout}>
          <div style={{ display: 'grid', gap: '18px' }}>
            {/* Proposal Totals & Scope Table */}
            <section className={styles.panel}>
              <div className={styles.kpiGrid} style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                <div className={`${styles.rowCard} ${styles.panelDark}`}>
                  <span className={styles.kpiLabel}>Selected Total</span>
                  <strong className={styles.kpiValue}>
                    {formatPhp(activeRevision.selected_total_cents, { wholeOnly: true })}
                  </strong>
                  <span className={styles.kpiHint}>
                    {activeRevision.provisional_included_cents > 0
                      ? `Incl. ${formatPhp(activeRevision.provisional_included_cents, { wholeOnly: true })} provisional`
                      : 'Fixed / measured scope'}
                  </span>
                </div>
                <div className={styles.rowCard}>
                  <span className={styles.kpiLabel}>Validity &amp; Status</span>
                  <strong style={{ fontSize: '1.15rem' }}>
                    {QUOTATION_STATUS_LABELS[activeRevision.status]}
                  </strong>
                  <span className={styles.kpiHint}>
                    Valid until: {activeRevision.valid_until || 'Not set'}
                  </span>
                </div>
                <div className={styles.rowCard}>
                  <span className={styles.kpiLabel}>Content Lock Hash</span>
                  <strong style={{ fontFamily: 'monospace', fontSize: '0.95rem' }}>
                    {activeRevision.content_hash || 'Pending'}
                  </strong>
                  <span className={styles.kpiHint}>
                    Lock v{activeRevision.version_lock} · Drawings: {activeRevision.drawing_refs || '—'}
                  </span>
                </div>
              </div>

              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Work Item</th>
                      <th>Participation &amp; Basis</th>
                      <th className={styles.num}>Qty</th>
                      <th className={styles.num}>Rate</th>
                      <th className={styles.num}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeLines.map((l) => (
                      <tr
                        key={l.id}
                        style={{
                          opacity:
                            l.participation === 'optional' && !l.is_selected ? 0.65 : 1,
                        }}
                      >
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <strong>{l.line_code}</strong>
                        </td>
                        <td>
                          <strong>{l.description}</strong>
                          <div className={styles.kpiHint}>{l.scope_group}</div>
                        </td>
                        <td>
                          <span
                            className={`${styles.badge} ${
                              l.price_basis === 'awaiting_price'
                                ? styles.badgeRed
                                : l.price_basis === 'provisional'
                                  ? styles.badgeAmber
                                  : styles.badgeGreen
                            }`}
                          >
                            {l.participation === 'optional'
                              ? l.is_selected
                                ? 'Optional (Selected)'
                                : 'Optional (Excluded)'
                              : l.participation}{' '}
                            · {l.price_basis}
                          </span>
                        </td>
                        <td className={styles.num}>{formatQuotationUnit(l.quantity - l.deduction_qty, l.unit)}</td>
                        <td className={styles.num}>
                          {l.rate_cents !== null ? formatPhp(l.rate_cents, { wholeOnly: true }) : '—'}
                        </td>
                        <td className={styles.num}>
                          <strong>{formatPhp(l.line_total_cents, { wholeOnly: true })}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Payment Milestones Table */}
            <section className={styles.panel}>
              <h2>Payment Milestones ({activeRevision.payment_mode})</h2>
              <div className={styles.tableWrap}>
                <table className={styles.table} style={{ minWidth: '480px' }}>
                  <thead>
                    <tr>
                      <th>Milestone</th>
                      <th className={styles.num}>Share</th>
                      <th className={styles.num}>Gross</th>
                      {activeRevision.retention_pct > 0 && (
                        <>
                          <th className={styles.num}>Withheld ({activeRevision.retention_pct}%)</th>
                          <th className={styles.num}>Due Now</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {activeMilestones.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <strong>{m.name}</strong>
                          {m.trigger_event && <div className={styles.kpiHint}>{m.trigger_event}</div>}
                        </td>
                        <td className={styles.num}>
                          {m.share_pct != null ? `${m.share_pct}%` : 'Fixed'}
                        </td>
                        <td className={styles.num}>
                          <strong>{formatPhp(m.allocated_gross_cents, { wholeOnly: true })}</strong>
                        </td>
                        {activeRevision.retention_pct > 0 && (
                          <>
                            <td className={styles.num}>
                              {formatPhp(m.retention_withheld_cents, { wholeOnly: true })}
                            </td>
                            <td className={styles.num}>
                              <strong>{formatPhp(m.net_due_cents, { wholeOnly: true })}</strong>
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Audit & Delivery Events */}
            <section className={styles.panel}>
              <h2>Proposal Audit &amp; Delivery Log</h2>
              <div className={styles.tableWrap}>
                <table className={styles.table} style={{ minWidth: '480px' }}>
                  <thead>
                    <tr>
                      <th>Time (UTC)</th>
                      <th>Action</th>
                      <th>By</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.map((ev) => (
                      <tr key={ev.id}>
                        <td style={{ whiteSpace: 'nowrap' }}>{ev.created_at.slice(0, 16).replace('T', ' ')}</td>
                        <td>
                          <span className={`${styles.badge} ${styles.badgeSlate}`}>{ev.action}</span>
                        </td>
                        <td>{ev.actor_id ? actorNames[ev.actor_id] ?? 'Member' : 'System'}</td>
                        <td>
                          {ev.channel ? `Via ${ev.channel} ` : ''}
                          {ev.recipient ? `to ${ev.recipient} — ` : ''}
                          {ev.reason || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* RIGHT RAIL: Delivery Message, Delivery Log, Client Confirmation & Signed Contract Handoff */}
          <aside className={styles.stickyRail}>
            {msgResult && (
              <section className={styles.panel}>
                <div className={styles.panelHead}>
                  <h3>Client Delivery Message</h3>
                  <button
                    type="button"
                    className={`${styles.btnOutline} ${styles.btnSmall}`}
                    disabled={!msgResult.ok}
                    onClick={async () => {
                      await navigator.clipboard.writeText(msgResult.message);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2500);
                    }}
                  >
                    {copied ? 'Copied!' : 'Copy message'}
                  </button>
                </div>
                <div className={styles.msgBox}>{msgResult.message}</div>
                <span className={styles.kpiHint}>
                  Copy message &amp; Download PDF never mark the quotation as delivered (Q12).
                </span>
              </section>
            )}

            {/* Record Delivery (Q12) */}
            {canEdit && (
              <section className={styles.panel}>
                <h3>Record Client Delivery</h3>
                <form action={deliveryAction} style={{ display: 'grid', gap: '10px' }}>
                  <input type="hidden" name="quotation_id" value={quotation.id} />
                  <input type="hidden" name="revision_id" value={activeRevision.id} />
                  <label className={styles.field}>
                    Channel
                    <select name="channel" defaultValue="messenger">
                      <option value="messenger">Facebook Messenger</option>
                      <option value="email">Email</option>
                      <option value="pdf_handover">Printed / Handover</option>
                      <option value="in_person">In-Person Review</option>
                    </select>
                  </label>
                  <label className={styles.field}>
                    Recipient
                    <input name="recipient" required defaultValue={quotation.client_name} />
                  </label>
                  <label className={styles.field}>
                    Next Follow-Up Due
                    <input name="next_action_due" type="date" defaultValue={todayIso} />
                  </label>
                  <div className={styles.actions}>
                    <button
                      type="submit"
                      name="outcome"
                      value="delivered"
                      className={styles.btnPrimary}
                      disabled={
                        deliveryPending || !['approved', 'issued'].includes(activeRevision.status)
                      }
                    >
                      Confirm Sent
                    </button>
                    <button
                      type="submit"
                      name="outcome"
                      value="failed"
                      className={styles.btnOutline}
                      disabled={
                        deliveryPending || !['approved', 'issued'].includes(activeRevision.status)
                      }
                    >
                      Log Failed Send
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* Record Client Confirmation (Q13) */}
            {canEdit && (
              <section className={styles.panel}>
                <h3>Client Confirmation (Q13)</h3>
                {confirmGuard && !confirmGuard.allowed ? (
                  <p className={styles.kpiHint}>{confirmGuard.reason}</p>
                ) : (
                  <form action={confirmAction} style={{ display: 'grid', gap: '10px' }}>
                    <input type="hidden" name="quotation_id" value={quotation.id} />
                    <input type="hidden" name="revision_id" value={activeRevision.id} />
                    <label className={styles.field}>
                      Confirmation Evidence
                      <input
                        name="evidence"
                        required
                        placeholder="e.g. Client signed conforme on 16 Dec via email"
                      />
                    </label>
                    <button type="submit" className={styles.btnDark} disabled={confirmPending}>
                      {confirmPending ? 'Recording…' : 'Record Client Confirmation'}
                    </button>
                  </form>
                )}
              </section>
            )}

            {/* Signed Contract -> Cash Flow Project Handoff (Q17, Admin Only) */}
            {isAdmin && (
              <section className={styles.panel}>
                <h3>Signed Contract → Project Setup</h3>
                {quotation.linked_project_id ? (
                  <div className={styles.statusOk}>
                    Converted under contract <strong>{quotation.contract_ref}</strong>.{' '}
                    <Link
                      href={`/cashflow/projects/${quotation.linked_project_id}`}
                      style={{ fontWeight: 700, color: 'inherit' }}
                    >
                      Open in Cash Flow ›
                    </Link>
                  </div>
                ) : (
                  <form action={convertAction} style={{ display: 'grid', gap: '10px' }}>
                    <input type="hidden" name="quotation_id" value={quotation.id} />
                    <p className={styles.kpiHint} style={{ margin: 0 }}>
                      Creates at most ONE Cash Flow project after signed contract verification.
                      Leaves all wallet balances untouched and posts zero cash receipts.
                    </p>
                    <label className={styles.field}>
                      Unique Signed Contract Ref
                      <input name="contract_ref" required placeholder="e.g. CTR-2026-001" />
                    </label>
                    <label className={styles.field}>
                      Cash Flow Project Code
                      <input name="project_code" required placeholder="e.g. PS-2026-015" />
                    </label>
                    <label className={styles.field}>
                      Separately Approved Internal Cost Budget (PHP)
                      <input
                        name="approved_internal_budget_php"
                        inputMode="decimal"
                        required
                        defaultValue="0"
                      />
                    </label>
                    <button
                      type="submit"
                      className={styles.btnPrimary}
                      disabled={
                        convertPending ||
                        !['client_confirmed', 'issued', 'contract_signed'].includes(
                          quotation.latest_status,
                        )
                      }
                    >
                      {convertPending ? 'Creating Project…' : 'Create Cash Flow Project'}
                    </button>
                  </form>
                )}
              </section>
            )}

            {canEdit && (
              <section className={styles.panel}>
                <div className={styles.actions} style={{ gap: '6px' }}>
                  {(
                    [
                      ['on_hold', 'On Hold'],
                      ['declined', 'Declined'],
                      ['withdrawn', 'Withdraw'],
                    ] as Array<[Extract<QuotationStatus, 'on_hold' | 'declined' | 'withdrawn'>, string]>
                  ).map(([st, lbl]) => (
                    <button
                      key={st}
                      type="button"
                      className={`${styles.btnOutline} ${styles.btnSmall}`}
                      disabled={isUpdatingDisp}
                      onClick={() =>
                        startDisp(async () => {
                          const res = await updateQuotationDispositionAction(quotation.id, st, lbl);
                          setDispMsg(res.message);
                        })
                      }
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
