'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { formatPhp, type UserRole } from '@/domain/cashflow';
import {
  PAYMENT_STATUS_LABELS,
  buildPaymentProofDownloadName,
  reconcilePartialPaydaySettlement,
} from '@/domain/payroll';
import type { PayrollDataset } from '@/lib/payroll/dal';
import {
  reconcilePaymentAction,
  submitPaymentInstructionAction,
  type PayActionState,
} from '../actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: PayActionState = { ok: false };

export function PaymentsClient({
  role,
  dataset,
  todayIso,
}: {
  role: UserRole;
  dataset: PayrollDataset;
  todayIso: string;
}) {
  const isAdmin = role === 'admin';
  const [subState, subAction, subPending] = useActionState(
    submitPaymentInstructionAction,
    INIT_STATE,
  );
  const [recState, recAction, recPending] = useActionState(reconcilePaymentAction, INIT_STATE);

  if (role === 'viewer') {
    return (
      <section className={styles.panel}>
        <h1>Payroll payments (Restricted)</h1>
        <p className={styles.pageSub}>
          Finance settlement and Cash Flow matching are restricted to authorized Finance/Admin
          staff. View your own payment status in{' '}
          <Link href="/me/payslips" style={{ fontWeight: 700, color: '#1c4e80' }}>
            My Payslips ›
          </Link>
        </p>
      </section>
    );
  }

  const workerMap = new Map(dataset.workers.map((w) => [w.id, w]));
  const runMap = new Map(dataset.runs.map((r) => [r.id, r]));
  const accMap = new Map(dataset.accounts.map((a) => [a.id, a]));

  const lockedRunIds = new Set(
    dataset.runs
      .filter((r) =>
        ['locked', 'submitted', 'partly_settled', 'reconciled', 'adjusted'].includes(r.status),
      )
      .map((r) => r.id),
  );

  const payableStatements = dataset.statements.filter(
    (s) =>
      lockedRunIds.has(s.run_id) &&
      s.net_pay_cents > 0 &&
      (s.payment_status === 'unpaid' || s.payment_status === 'failed'),
  );

  const summary = reconcilePartialPaydaySettlement(
    dataset.payments.map((p) => ({
      id: p.id,
      expectedCents: p.expected_amount_cents,
      status: p.status,
    })),
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Finance settlement &amp; Cash Flow reconciliation</h1>
          <p className={styles.pageSub}>
            Submit payment instructions, prevent retries when prior results are unknown (P17), retry
            only confirmed failures (P18), and match settled wages once to Cash Flow with proof
            links (P19–P22).
          </p>
        </div>

        <div className={styles.actions}>
          <a href="/api/payroll/export?kind=payments" className={styles.btnOutline}>
            Export Payments CSV
          </a>
          <a
            href="/api/payroll/forms/cash-ack"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Print Blank Cash Form 04
          </a>
        </div>
      </div>

      {subState.error && <div className={styles.statusErr}>{subState.error}</div>}
      {subState.ok && <div className={styles.statusOk}>{subState.message}</div>}
      {recState.error && <div className={styles.statusErr}>{recState.error}</div>}
      {recState.ok && <div className={styles.statusOk}>{recState.message}</div>}

      {/* Settlement KPI Strip (P18) */}
      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Approved obligations</span>
          <strong className={styles.kpiValue}>{formatPhp(summary.approvedTotalCents)}</strong>
          <span className={styles.kpiHint}>{dataset.payments.length} payment instruction(s)</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Settled to Cash Flow</span>
          <strong className={`${styles.kpiValue} ${styles.positive}`}>
            {formatPhp(summary.settledTotalCents)}
          </strong>
          <span className={styles.kpiHint}>Posted once per verified settlement</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Outstanding due</span>
          <strong className={`${styles.kpiValue} ${summary.outstandingTotalCents > 0 ? styles.warn : ''}`}>
            {formatPhp(summary.outstandingTotalCents)}
          </strong>
          <span className={styles.kpiHint}>{summary.retryableIds.length} failed row(s) eligible for retry</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Ready to release</span>
          <strong className={styles.kpiValue}>{payableStatements.length}</strong>
          <span className={styles.kpiHint}>Locked statements awaiting instruction</span>
        </article>
      </section>

      {/* Ready-to-Submit Locked Statements */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Submit payment instructions ({payableStatements.length})</h2>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Statement</th>
                <th>Employee · Channel</th>
                <th className={styles.num}>Net Due</th>
                <th>Release Instruction</th>
              </tr>
            </thead>
            <tbody>
              {payableStatements.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: '22px', color: '#6b685d' }}>
                    No unpaid or failed locked statements pending instruction.
                  </td>
                </tr>
              ) : (
                payableStatements.map((st) => {
                  const w = workerMap.get(st.worker_id);
                  return (
                    <tr key={st.id}>
                      <td>
                        <strong>{st.statement_ref}</strong>
                        <div style={{ fontSize: '0.76rem', color: '#6b685d' }}>
                          {st.payment_status === 'failed' ? 'Retry confirmed failure (P18)' : 'Locked'}
                        </div>
                      </td>
                      <td>
                        <strong>{w?.employee_code ?? ''}</strong> {w?.full_name ?? ''}
                        <div style={{ fontSize: '0.76rem', color: '#6b685d' }}>
                          {w?.bank_name ? `${w.bank_name} ${w.bank_account_masked}` : w?.payment_channel_default}
                        </div>
                      </td>
                      <td className={styles.num}><strong>{formatPhp(st.net_pay_cents)}</strong></td>
                      <td>
                        {isAdmin ? (
                          <form
                            action={subAction}
                            style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}
                          >
                            <input type="hidden" name="statement_id" value={st.id} />
                            <select name="funding_account_id" className={styles.select} style={{ width: '170px' }}>
                              <option value="">Select funding account</option>
                              {dataset.accounts.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.name} ({a.account_type})
                                </option>
                              ))}
                            </select>
                            <select
                              name="channel"
                              className={styles.select}
                              defaultValue={w?.payment_channel_default ?? 'bank_transfer'}
                              style={{ width: '130px' }}
                            >
                              <option value="bank_transfer">Bank transfer</option>
                              <option value="ewallet">E-wallet</option>
                              <option value="cheque">Cheque</option>
                              <option value="cash">Cash release</option>
                            </select>
                            <button
                              type="submit"
                              className={`${styles.btnPrimary} ${styles.btnSmall}`}
                              disabled={subPending}
                            >
                              Submit payment
                            </button>
                          </form>
                        ) : (
                          <span style={{ fontSize: '0.82rem', color: '#6b685d' }}>Admin Finance release required</span>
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

      {/* Active & Settled Payment Instructions */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Payment instructions &amp; settlement proof ({dataset.payments.length})</h2>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Payment · Attempt</th>
                <th>Employee · Account</th>
                <th className={styles.num}>Amount</th>
                <th>Status &amp; Proofs</th>
                <th>Reconcile / Cash Flow Match</th>
              </tr>
            </thead>
            <tbody>
              {dataset.payments.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '22px', color: '#6b685d' }}>
                    No payment instructions submitted yet.
                  </td>
                </tr>
              ) : (
                dataset.payments.map((p) => {
                  const w = workerMap.get(p.worker_id);
                  const r = runMap.get(p.run_id);
                  const acc = p.funding_account_id ? accMap.get(p.funding_account_id) : null;
                  const safeFileName = buildPaymentProofDownloadName({
                    dateIso: todayIso,
                    runRef: r?.run_ref ?? 'PAY',
                    paymentRef: p.payment_ref,
                    channelTag:
                      p.channel === 'cash'
                        ? 'CASH'
                        : p.channel === 'cheque'
                          ? 'CHEQUE'
                          : p.channel === 'ewallet'
                            ? 'EWALLET'
                            : 'BANK',
                    seqNo: p.proof_refs.length + 1,
                  });

                  return (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.payment_ref}</strong> · #{p.attempt_no}
                        <div style={{ fontSize: '0.76rem', color: '#6b685d' }}>{r?.run_ref ?? ''}</div>
                      </td>
                      <td>
                        <strong>{w?.employee_code ?? ''}</strong> {w?.full_name ?? ''}
                        <div style={{ fontSize: '0.76rem', color: '#6b685d' }}>
                          {acc?.name ?? 'Account not set'} · {p.channel}
                        </div>
                      </td>
                      <td className={styles.num}><strong>{formatPhp(p.expected_amount_cents)}</strong></td>
                      <td>
                        <strong>{PAYMENT_STATUS_LABELS[p.status]}</strong>
                        {p.bank_reference && (
                          <div style={{ fontSize: '0.76rem', color: '#5b5a52' }}>Ref: {p.bank_reference}</div>
                        )}
                        {p.proof_refs.length > 0 && (
                          <div style={{ fontSize: '0.76rem', color: '#146c43' }}>
                            {p.proof_refs.length} proof file(s) linked
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'grid', gap: '6px' }}>
                          {isAdmin && p.status !== 'settled' && p.status !== 'failed' && (
                            <form
                              action={recAction}
                              style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}
                            >
                              <input type="hidden" name="payment_id" value={p.id} />
                              <input
                                name="bank_reference"
                                className={styles.input}
                                placeholder="Bank / voucher ref"
                                style={{ width: '125px', padding: '4px 6px' }}
                              />
                              <input
                                name="batch_debit_ref"
                                className={styles.input}
                                placeholder="Batch ID (opt)"
                                style={{ width: '110px', padding: '4px 6px' }}
                              />
                              {p.channel === 'cash' && (
                                <select
                                  name="bank_withdraw_account_id"
                                  className={styles.select}
                                  style={{ width: '145px', padding: '4px 6px' }}
                                >
                                  <option value="">Bank withdraw leg (opt)</option>
                                  {dataset.accounts
                                    .filter((a) => a.account_type === 'bank')
                                    .map((a) => (
                                      <option key={a.id} value={a.id}>
                                        From {a.name}
                                      </option>
                                    ))}
                                </select>
                              )}
                              <button
                                type="submit"
                                name="outcome"
                                value="settle"
                                className={`${styles.btnPrimary} ${styles.btnSmall}`}
                                disabled={recPending}
                              >
                                Confirm Settled
                              </button>
                              <button
                                type="submit"
                                name="outcome"
                                value="mark_failed"
                                className={`${styles.btnOutline} ${styles.btnSmall}`}
                                disabled={recPending}
                              >
                                Mark Failed
                              </button>
                              <button
                                type="submit"
                                name="outcome"
                                value="mark_unknown"
                                className={`${styles.btnOutline} ${styles.btnSmall}`}
                                disabled={recPending}
                              >
                                Result Unknown
                              </button>
                            </form>
                          )}

                          {isAdmin && p.status === 'settled' && (
                            <form action={recAction} style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              <input type="hidden" name="payment_id" value={p.id} />
                              <input type="hidden" name="outcome" value="attach_proof" />
                              <input
                                name="proof_ref"
                                className={styles.input}
                                defaultValue={safeFileName}
                                style={{ width: '220px', padding: '4px 6px' }}
                              />
                              <button
                                type="submit"
                                className={`${styles.btnOutline} ${styles.btnSmall}`}
                                disabled={recPending}
                              >
                                + Link Proof (P19)
                              </button>
                            </form>
                          )}

                          {p.channel === 'cash' && (
                            <a
                              href={`/api/payroll/forms/cash-ack?id=${p.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`${styles.btnOutline} ${styles.btnSmall}`}
                              style={{ justifySelf: 'start' }}
                            >
                              Print Cash Ack 04
                            </a>
                          )}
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
    </>
  );
}
