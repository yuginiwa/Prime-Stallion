'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatPhp, type UserRole } from '@/domain/cashflow';
import {
  ESTIMATE_STATUS_LABELS,
  buildClientSafePayload,
} from '@/domain/estimates';
import type { EstimateDetailDataset } from '@/lib/estimates/dal';
import { reviewDecisionAction, type EstimateActionResult } from '../../actions';
import styles from '../../estimates.module.css';

const initialResult: EstimateActionResult = { ok: false, message: '' };

export function EstimateReviewClient({
  role,
  detail,
}: {
  role: UserRole;
  detail: EstimateDetailDataset;
}) {
  const { estimate, revisions, scenariosByRevision, linesByScenario, rates, todayIso } = detail;
  const isAdmin = role === 'admin';
  const latestRevision = revisions[0];
  const revScenarios = latestRevision ? scenariosByRevision[latestRevision.id] ?? [] : [];
  const selected =
    revScenarios.find((s) => s.id === latestRevision?.selected_scenario_id) ?? revScenarios[0];
  const lines = selected ? linesByScenario[selected.id] ?? [] : [];
  const matchedSpec =
    rates.find((r) => r.package_name === selected?.package_name)?.spec_rows ?? [];

  const [allowPartial, setAllowPartial] = useState(false);
  const [decisionState, decisionAction, decisionPending] = useActionState(
    reviewDecisionAction,
    initialResult,
  );

  if (!latestRevision || !selected) {
    return (
      <section className={styles.panel}>
        <p>No revision available to review.</p>
        <Link href={`/estimates/${estimate.id}`} className={styles.btnOutline}>
          ‹ Back to estimate
        </Link>
      </section>
    );
  }

  const clientPreview = buildClientSafePayload({
    estimate,
    revision: latestRevision,
    scenario: selected,
    lines,
    specRows: matchedSpec,
  });

  const pdfHref = `/api/estimates/${estimate.id}/revisions/R${String(latestRevision.revision_no).padStart(2, '0')}/pdf`;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link
            href={`/estimates/${estimate.id}`}
            className={styles.kpiHint}
            style={{ textDecoration: 'underline' }}
          >
            ‹ Back to {estimate.estimate_no}
          </Link>
          <h1 style={{ marginTop: '4px' }}>
            Review &amp; Client Preview · R{String(latestRevision.revision_no).padStart(2, '0')}
          </h1>
          <p className={styles.pageSub}>
            Inspect the exact client-visible summary before approving client issue. Internal notes
            are stripped from the preview on the right.
          </p>
        </div>

        <a href={pdfHref} target="_blank" rel="noopener noreferrer" className={styles.btnDark}>
          Open Full A4 Client PDF ↗
        </a>
      </div>

      {decisionState.message && (
        <div className={decisionState.ok ? styles.statusOk : styles.statusErr} role="status">
          {decisionState.message}
        </div>
      )}

      <div className={styles.splitLayout}>
        {/* LEFT: Internal Review Checklist & Admin Approval Controls */}
        <div style={{ display: 'grid', gap: '16px' }}>
          <section className={styles.panel}>
            <h2>Internal Verification Checklist</h2>
            <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '8px', fontSize: '0.88rem' }}>
              <li>
                Stage: <strong>{ESTIMATE_STATUS_LABELS[latestRevision.status]}</strong>
              </li>
              <li>
                Rate Eligibility:{' '}
                {selected.uses_sample_rates ? (
                  <strong className={styles.negative}>
                    Blocked — uses inactive sample rates (publish rates &amp; reprice first)
                  </strong>
                ) : selected.needs_rate_review ? (
                  <strong className={styles.negative}>Blocked — missing or conflicting rate</strong>
                ) : (
                  <strong className={styles.positive}>Approved rates verified</strong>
                )}
              </li>
              <li>
                Scope Completeness:{' '}
                {selected.is_complete ? (
                  <strong className={styles.positive}>Complete priced scope</strong>
                ) : (
                  <strong className={styles.warn}>
                    Partial estimate ({clientPreview.pendingItems.length} item(s) still need pricing)
                  </strong>
                )}
              </li>
            </ul>

            {selected.warnings.length > 0 && (
              <div className={styles.statusWarn}>
                <strong>System Flags:</strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
                  {selected.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className={styles.rowCard}>
              <span className={styles.kpiLabel}>Internal Notes (Never Shown to Client)</span>
              <p style={{ margin: 0, fontSize: '0.88rem' }}>
                {latestRevision.internal_notes || 'No internal notes recorded.'}
              </p>
            </div>
          </section>

          {isAdmin ? (
            <section className={styles.panel}>
              <h2>Approver Decision</h2>
              <form action={decisionAction} style={{ display: 'grid', gap: '12px' }}>
                <input type="hidden" name="estimate_id" value={estimate.id} />
                <input type="hidden" name="revision_id" value={latestRevision.id} />
                <input
                  type="hidden"
                  name="allow_partial_release"
                  value={allowPartial ? 'true' : 'false'}
                />

                <label className={styles.field}>
                  Review Comments / Required Changes
                  <textarea
                    name="review_notes"
                    rows={3}
                    defaultValue={latestRevision.review_notes}
                    placeholder="Record approval notes or specific rows sales must correct"
                  />
                </label>

                <label className={styles.field}>
                  Approved Validity Date (Optional)
                  <input
                    name="valid_until"
                    type="date"
                    defaultValue={latestRevision.valid_until ?? todayIso}
                  />
                </label>

                {!selected.is_complete && (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem' }}>
                    <input
                      type="checkbox"
                      checked={allowPartial}
                      onChange={(e) => setAllowPartial(e.target.checked)}
                    />
                    <strong>Approve explicit Partial-Scope Release</strong> (displays &ldquo;Partial
                    estimate&rdquo; banner with pending items)
                  </label>
                )}

                <div className={styles.actions}>
                  <button
                    type="submit"
                    name="decision"
                    value="approve"
                    className={styles.btnPrimary}
                    disabled={
                      decisionPending ||
                      selected.uses_sample_rates ||
                      selected.needs_rate_review ||
                      (!selected.is_complete && !allowPartial)
                    }
                  >
                    {decisionPending ? 'Saving…' : 'Approve & Lock Revision'}
                  </button>
                  <button
                    type="submit"
                    name="decision"
                    value="request_changes"
                    className={styles.btnDanger}
                    disabled={decisionPending}
                  >
                    Request Changes
                  </button>
                </div>
              </form>
            </section>
          ) : (
            <div className={styles.statusWarn}>
              Admin / Approver access is required to lock or reject this revision.
            </div>
          )}
        </div>

        {/* RIGHT: Exact Client-Safe Preview (E14) */}
        <section className={styles.panel} aria-label="Exact client preview">
          <div className={styles.panelHead}>
            <h2>Exact Client-Safe Copy</h2>
            <span className={`${styles.badge} ${clientPreview.isPartial ? styles.badgeAmber : styles.badgeGreen}`}>
              {clientPreview.isPartial ? 'Partial estimate' : 'Preliminary estimate'}
            </span>
          </div>

          <div className={styles.rowCard}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <strong>{clientPreview.clientName}</strong>
                <div className={styles.kpiHint}>
                  {clientPreview.projectName} · {clientPreview.location}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <strong>
                  {clientPreview.estimateNo} {clientPreview.revisionLabel}
                </strong>
                <div className={styles.kpiHint}>{clientPreview.dateIso}</div>
              </div>
            </div>
          </div>

          <div className={`${styles.rowCard} ${styles.panelDark}`}>
            <span className={styles.kpiLabel}>
              {clientPreview.packageLabel} · {clientPreview.totalAreaLabel}
            </span>
            <strong style={{ fontSize: '1.8rem' }}>
              {formatPhp(clientPreview.preliminaryTotalCents)}
            </strong>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table} style={{ minWidth: '340px' }}>
              <thead>
                <tr>
                  <th>Level / Scope</th>
                  <th className={styles.num}>Qty</th>
                  <th className={styles.num}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {clientPreview.areaLines.map((l, i) => (
                  <tr key={`a-${i}`}>
                    <td>
                      <strong>{l.level}</strong> — {l.description}
                    </td>
                    <td className={styles.num}>{l.qtyLabel}</td>
                    <td className={styles.num}>{formatPhp(l.amountCents)}</td>
                  </tr>
                ))}
                {clientPreview.extrasAndAllowances.map((e, i) => (
                  <tr key={`e-${i}`}>
                    <td>
                      <strong>{e.description}</strong> ({e.stateLabel})
                    </td>
                    <td className={styles.num}>{e.qtyLabel}</td>
                    <td className={styles.num}>{formatPhp(e.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {clientPreview.pendingItems.length > 0 && (
            <div className={styles.statusWarn}>
              <strong>Pending Pricing:</strong>{' '}
              {clientPreview.pendingItems.map((p) => p.description).join(', ')}
            </div>
          )}

          {clientPreview.exclusions.length > 0 && (
            <div style={{ fontSize: '0.84rem' }}>
              <strong>Exclusions:</strong>{' '}
              {clientPreview.exclusions
                .map((x) => `${x.description} (${x.suppliedBy})`)
                .join(' · ')}
            </div>
          )}

          <p className={styles.kpiHint} style={{ borderLeft: '3px solid #dfbd77', paddingLeft: '10px' }}>
            {clientPreview.qualificationNotice}
          </p>
        </section>
      </div>
    </>
  );
}
