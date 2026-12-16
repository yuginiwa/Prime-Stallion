'use client';

import { useActionState, useState } from 'react';
import { formatPhp, formatShortDate } from '@/domain/cashflow';
import {
  PROOF_STATUS_LABELS,
  buildPaymentProofDownloadFilename,
  computeBillingProofState,
  type CpPaymentProofRow,
} from '@/domain/client-care';
import {
  submitPaymentProofAction,
  type ClientCareActionState,
} from '@/lib/client-care/actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: ClientCareActionState = { ok: false };

export function ClientBillingClient({
  canViewBilling,
  proofs,
  todayIso,
}: {
  canViewBilling: boolean;
  proofs: CpPaymentProofRow[];
  todayIso: string;
}) {
  const [state, action, pending] = useActionState(submitPaymentProofAction, INIT_STATE);
  const [submissionKey] = useState(() => `proof-${Date.now()}`);

  // C11: Strictly zero billing amounts, documents, or proof metadata for non-financial viewers!
  if (!canViewBilling) {
    return (
      <section className={styles.panel}>
        <h1>Billing access not enabled</h1>
        <p className={styles.pageSub}>
          Your account is not authorized to view project statements, amounts, or payment proofs
          (C11). Contact your Prime Stallion project coordinator if you require financial access.
        </p>
      </section>
    );
  }

  // Group billing states by billing_ref (C08/C09/C10)
  const billingRefs = Array.from(new Set(proofs.map((p) => p.billing_ref)));

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Statements &amp; payment proof</h1>
          <p className={styles.pageSub}>
            Pending proof uploads stay separate from your confirmed balance until Finance verifies
            the transfer (C08–C10). Never follow bank-account changes sent through informal chat.
          </p>
        </div>
      </div>

      {state.error && <div className={styles.statusErr}>{state.error}</div>}
      {state.ok && <div className={styles.statusOk}>{state.message}</div>}

      {/* Upload Proof Form */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Submit payment proof</h2>
        </div>

        <form action={action} className={styles.formGrid}>
          <input type="hidden" name="submission_key" value={submissionKey} />
          <label className={styles.field}>
            <span className={styles.label}>Project code</span>
            <input name="project_code" className={styles.input} placeholder="e.g. PS-026" required />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Unit label</span>
            <input name="unit_label" className={styles.input} defaultValue="Main Unit" />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Issued billing ref</span>
            <input name="billing_ref" className={styles.input} placeholder="e.g. BIL-003" required />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Claimed transfer amount (PHP)</span>
            <input name="claimed_amount_php" className={styles.input} placeholder="e.g. 40000" required />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Payment date</span>
            <input type="date" name="payment_date" className={styles.input} defaultValue={todayIso} required />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Method</span>
            <select name="payment_method" className={styles.select} defaultValue="bank_transfer">
              <option value="bank_transfer">Bank transfer / InstaPay / PESONet</option>
              <option value="check_pdc">Cheque</option>
              <option value="gcash">E-wallet</option>
              <option value="cash">Cash receipt</option>
            </select>
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Bank reference number</span>
            <input name="bank_reference" className={styles.input} placeholder="Reference / trace no." required />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Receipt file name</span>
            <input name="file_name" className={styles.input} placeholder="transfer-receipt.pdf" />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Billing gross (PHP, optional)</span>
            <input name="gross_billing_php" className={styles.input} placeholder="0.00" />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Retention held (PHP, optional)</span>
            <input name="retention_held_php" className={styles.input} placeholder="0.00" />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Prior cleared (PHP, optional)</span>
            <input name="prior_cleared_php" className={styles.input} placeholder="0.00" />
          </label>

          <div style={{ gridColumn: '1 / -1' }}>
            <button type="submit" className={styles.btnPrimary} disabled={pending}>
              {pending ? 'Uploading…' : 'Submit Proof for Finance Check'}
            </button>
          </div>
        </form>
      </section>

      {/* Billing Reconciliation Summary */}
      {billingRefs.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Billing status summary (C08 / C09 / C10)</h2>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Billing Ref</th>
                  <th className={styles.num}>Cleared to Date</th>
                  <th className={styles.num}>Pending Review</th>
                  <th className={styles.num}>Outstanding</th>
                  <th className={styles.num}>Held Retention</th>
                </tr>
              </thead>
              <tbody>
                {billingRefs.map((ref) => {
                  const group = proofs.filter((p) => p.billing_ref === ref);
                  const first = group[0];
                  const calc = computeBillingProofState({
                    grossBillingCents: first.gross_billing_cents,
                    retentionHeldCents: first.retention_held_cents,
                    priorClearedCents: first.prior_cleared_cents,
                    proofs: group.map((p) => ({
                      submissionKey: p.submission_key ?? p.id,
                      claimedAmountCents: p.claimed_amount_cents,
                      status: p.status,
                      matchedAmountCents: p.matched_amount_cents,
                    })),
                  });
                  return (
                    <tr key={ref}>
                      <td>
                        <strong>{ref}</strong> ({first.project_code})
                      </td>
                      <td className={styles.num}>{formatPhp(calc.clearedToDateCents)}</td>
                      <td className={styles.num}>{formatPhp(calc.pendingReviewCents)}</td>
                      <td className={styles.num}>
                        <strong>{formatPhp(calc.outstandingCents)}</strong>
                      </td>
                      <td className={styles.num}>{formatPhp(calc.heldRetentionCents)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Proof History */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Uploaded payment proofs ({proofs.length})</h2>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Proof Ref &amp; Download Name</th>
                <th>Billing &amp; Date</th>
                <th className={styles.num}>Claimed</th>
                <th className={styles.num}>Confirmed</th>
                <th>Status &amp; Finance Note</th>
              </tr>
            </thead>
            <tbody>
              {proofs.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '20px', color: '#6b685d' }}>
                    No payment proofs uploaded yet.
                  </td>
                </tr>
              ) : (
                proofs.map((p, idx) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.proof_ref}</strong>
                      <div style={{ fontSize: '0.74rem', fontFamily: 'monospace', color: '#6b685d' }}>
                        {buildPaymentProofDownloadFilename({
                          projectCode: p.project_code,
                          billingRef: p.billing_ref,
                          proofRef: p.proof_ref,
                          seqNo: idx + 1,
                        })}
                      </div>
                    </td>
                    <td>
                      {p.billing_ref} · {formatShortDate(p.payment_date)}
                    </td>
                    <td className={styles.num}>{formatPhp(p.claimed_amount_cents)}</td>
                    <td className={styles.num}>{formatPhp(p.matched_amount_cents)}</td>
                    <td>
                      <strong>{PROOF_STATUS_LABELS[p.status]}</strong>
                      {p.finance_note && (
                        <div style={{ fontSize: '0.78rem', color: '#5b5a52' }}>{p.finance_note}</div>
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
