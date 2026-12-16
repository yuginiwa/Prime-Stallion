'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { formatPhp, type UserRole } from '@/domain/cashflow';
import {
  QUOTATION_STATUS_LABELS,
  buildClientQuotationDoc,
} from '@/domain/quotations';
import type { QuotationDetailDataset } from '@/lib/quotations/dal';
import { reviewQuotationDecisionAction, type QuotationActionResult } from '../../actions';
import styles from '@/app/estimates/estimates.module.css';

const initialResult: QuotationActionResult = { ok: false, message: '' };

export function QuotationReviewClient({
  role,
  detail,
}: {
  role: UserRole;
  detail: QuotationDetailDataset;
}) {
  const { quotation, revisions, linesByRevision, milestonesByRevision, todayIso } = detail;
  const isAdmin = role === 'admin';
  const latestRev = revisions[0];
  const lines = latestRev ? linesByRevision[latestRev.id] ?? [] : [];
  const milestones = latestRev ? milestonesByRevision[latestRev.id] ?? [] : [];

  const [state, decisionAction, pending] = useActionState(
    reviewQuotationDecisionAction,
    initialResult,
  );

  if (!latestRev) {
    return (
      <section className={styles.panel}>
        <p>No revision found to review.</p>
        <Link href={`/quotations/${quotation.id}`} className={styles.btnOutline}>
          ‹ Back to quotation
        </Link>
      </section>
    );
  }

  const clientDoc = buildClientQuotationDoc({
    quotation,
    revision: latestRev,
    lines,
    milestones,
    todayIso,
  });

  const pdfHref = `/api/quotations/${quotation.id}/revisions/R${String(latestRev.revision_no).padStart(2, '0')}/pdf`;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link
            href={`/quotations/${quotation.id}`}
            className={styles.kpiHint}
            style={{ textDecoration: 'underline' }}
          >
            ‹ Back to {quotation.quotation_no}
          </Link>
          <h1 style={{ marginTop: '4px' }}>
            Review &amp; Client Preview · R{String(latestRev.revision_no).padStart(2, '0')}
          </h1>
          <p className={styles.pageSub}>
            Approval binds to content hash <code>{latestRev.content_hash}</code>. All internal notes
            and client budgets are stripped from the client copy on the right.
          </p>
        </div>
        <a href={pdfHref} target="_blank" rel="noopener noreferrer" className={styles.btnDark}>
          Inspect Exact 3-Page PDF ↗
        </a>
      </div>

      {state.message && (
        <div className={state.ok ? styles.statusOk : styles.statusErr} role="status">
          {state.message}
        </div>
      )}

      <div className={styles.splitLayout}>
        <div style={{ display: 'grid', gap: '16px' }}>
          <section className={styles.panel}>
            <h2>Internal Commercial &amp; Scope Verification</h2>
            <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '8px', fontSize: '0.88rem' }}>
              <li>
                Current status: <strong>{QUOTATION_STATUS_LABELS[latestRev.status]}</strong>
              </li>
              <li>
                Tax rule: <strong>{latestRev.tax_mode}</strong>
              </li>
              <li>
                Discount:{' '}
                <strong>
                  {formatPhp(latestRev.discount_cents)} (
                  {latestRev.discount_cents === 0
                    ? 'None'
                    : latestRev.discount_approved
                      ? 'Approved'
                      : 'Unapproved — requires admin sign-off'}
                  )
                </strong>
              </li>
              {latestRev.client_budget_cents !== null && (
                <li>
                  Internal client budget reference:{' '}
                  <strong>{formatPhp(latestRev.client_budget_cents, { wholeOnly: true })}</strong>{' '}
                  (never shown to client)
                </li>
              )}
            </ul>

            <div className={styles.rowCard}>
              <span className={styles.kpiLabel}>Internal Notes (Hidden from Client PDF)</span>
              <p style={{ margin: 0, fontSize: '0.86rem' }}>
                {latestRev.internal_notes || 'No internal notes.'}
              </p>
            </div>
          </section>

          {isAdmin ? (
            <section className={styles.panel}>
              <h2>Approver Decision</h2>
              <form action={decisionAction} style={{ display: 'grid', gap: '12px' }}>
                <input type="hidden" name="quotation_id" value={quotation.id} />
                <input type="hidden" name="revision_id" value={latestRev.id} />
                <input type="hidden" name="expected_content_hash" value={latestRev.content_hash} />

                <label className={styles.field}>
                  Reviewer Comments
                  <textarea
                    name="review_notes"
                    rows={3}
                    defaultValue={latestRev.review_notes}
                    placeholder="Record approval notes or specific line adjustments required"
                  />
                </label>

                <label className={styles.field}>
                  Approved Validity Date
                  <input
                    name="valid_until"
                    type="date"
                    defaultValue={latestRev.valid_until ?? todayIso}
                  />
                </label>

                <div className={styles.actions}>
                  <button
                    type="submit"
                    name="decision"
                    value="approve"
                    className={styles.btnPrimary}
                    disabled={pending}
                  >
                    {pending ? 'Locking…' : 'Approve & Lock Revision'}
                  </button>
                  <button
                    type="submit"
                    name="decision"
                    value="request_changes"
                    className={styles.btnDanger}
                    disabled={pending}
                  >
                    Request Changes
                  </button>
                </div>
              </form>
            </section>
          ) : (
            <div className={styles.statusWarn}>
              Approver / Admin permission is required to lock or return this revision.
            </div>
          )}
        </div>

        {/* Exact Client-Safe Summary Preview (Q14) */}
        <section className={styles.panel} aria-label="Exact client-safe proposal preview">
          <div className={styles.panelHead}>
            <h2>Client-Safe Proposal Preview</h2>
            <span className={`${styles.badge} ${clientDoc.isDraftForReview ? styles.badgeAmber : styles.badgeGreen}`}>
              {clientDoc.statusBannerTitle}
            </span>
          </div>

          <div className={`${styles.rowCard} ${styles.panelDark}`}>
            <span className={styles.kpiLabel}>
              {clientDoc.projectName} · {clientDoc.scopeHeadline}
            </span>
            <strong style={{ fontSize: '1.9rem' }}>
              {formatPhp(clientDoc.selectedTotalCents, { wholeOnly: true })}
            </strong>
            {clientDoc.provisionalIncludedCents > 0 && (
              <span style={{ fontSize: '0.82rem', color: '#dfbd77' }}>
                Includes {formatPhp(clientDoc.provisionalIncludedCents, { wholeOnly: true })} in
                provisional allowances.
              </span>
            )}
          </div>

          <div>
            <strong style={{ fontSize: '0.88rem' }}>How the price is built up</strong>
            <div className={styles.tableWrap} style={{ marginTop: '6px' }}>
              <table className={styles.table} style={{ minWidth: '300px' }}>
                <tbody>
                  {clientDoc.summaryGroups.map((g) => (
                    <tr key={g.label}>
                      <td>{g.label}</td>
                      <td className={styles.num}>
                        <strong>{formatPhp(g.amountCents, { wholeOnly: true })}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {clientDoc.optionalComparisons.length > 0 && (
            <div className={styles.rowCard}>
              <strong>Optional additions (excluded from selected total)</strong>
              {clientDoc.optionalComparisons.map((opt) => (
                <div key={opt.code} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                  <span>{opt.description}</span>
                  <span>
                    +{formatPhp(opt.amountCents, { wholeOnly: true })} →{' '}
                    <strong>{formatPhp(opt.alternativeTotalCents, { wholeOnly: true })}</strong>
                  </span>
                </div>
              ))}
            </div>
          )}

          <div>
            <strong style={{ fontSize: '0.88rem' }}>Payment milestones</strong>
            <div className={styles.tableWrap} style={{ marginTop: '6px' }}>
              <table className={styles.table} style={{ minWidth: '300px' }}>
                <tbody>
                  {clientDoc.milestones.map((m) => (
                    <tr key={m.name}>
                      <td>{m.name}</td>
                      <td className={styles.num}>{m.shareLabel}</td>
                      <td className={styles.num}>
                        <strong>{formatPhp(m.grossCents, { wholeOnly: true })}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
