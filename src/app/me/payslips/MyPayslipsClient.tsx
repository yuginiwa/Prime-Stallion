'use client';

import { useActionState } from 'react';
import { formatPhp, formatShortDate } from '@/domain/cashflow';
import {
  REVIEW_STATUS_LABELS,
  formatMinutesAsHours,
  type PayDisputeRow,
  type PayStatementRow,
  type PayTimeSegmentRow,
  type PayWorkerRow,
} from '@/domain/payroll';
import { fileDisputeAction, type PayActionState } from '@/app/payroll/actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: PayActionState = { ok: false };

export function MyPayslipsClient({
  myWorker,
  myStatements,
  mySegments,
  myDisputes,
}: {
  myWorker: PayWorkerRow | null;
  myStatements: PayStatementRow[];
  mySegments: PayTimeSegmentRow[];
  myDisputes: PayDisputeRow[];
}) {
  const [dispState, dispAction, dispPending] = useActionState(fileDisputeAction, INIT_STATE);

  if (!myWorker) {
    return (
      <section className={styles.panel}>
        <h1>My payslips &amp; time records</h1>
        <p className={styles.pageSub}>
          Your login account is not yet linked to a worker profile. Ask your Payroll Officer to
          link your user account in <strong>Payroll Settings</strong> so your private statements and
          attendance history appear here.
        </p>
      </section>
    );
  }

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>My payslips &amp; time records</h1>
          <p className={styles.pageSub}>
            {myWorker.employee_code} · {myWorker.full_name} · Private employee view — displays only
            your own records. Payslip delivery is separate from bank/cash settlement confirmation.
          </p>
        </div>
      </div>

      {dispState.error && <div className={styles.statusErr}>{dispState.error}</div>}
      {dispState.ok && <div className={styles.statusOk}>{dispState.message}</div>}

      {/* My Statements */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>My pay statements ({myStatements.length})</h2>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Statement · Rev</th>
                <th className={styles.num}>Paid Hours</th>
                <th className={styles.num}>Gross</th>
                <th className={styles.num}>Deductions / Adv</th>
                <th className={styles.num}>Net Pay</th>
                <th className={styles.num}>Advance Balance</th>
                <th>Payment Status</th>
                <th>Private PDF</th>
              </tr>
            </thead>
            <tbody>
              {myStatements.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '22px', color: '#6b685d' }}>
                    No payroll statements issued to your account yet.
                  </td>
                </tr>
              ) : (
                myStatements.map((st) => (
                  <tr key={st.id}>
                    <td>
                      <strong>{st.statement_ref}</strong> · R{st.revision_no}
                    </td>
                    <td className={styles.num}>
                      {formatMinutesAsHours(st.regular_minutes + st.overtime_minutes)}
                    </td>
                    <td className={styles.num}>{formatPhp(st.gross_cents)}</td>
                    <td className={styles.num}>
                      −{formatPhp(st.employee_deductions_cents + st.advance_recovery_cents)}
                    </td>
                    <td className={styles.num}><strong>{formatPhp(st.net_pay_cents)}</strong></td>
                    <td className={styles.num}>{formatPhp(st.advance_balance_after_cents)}</td>
                    <td>{st.payment_status}</td>
                    <td>
                      <a
                        href={`/api/payroll/forms/payslip?id=${st.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`${styles.btnOutline} ${styles.btnSmall}`}
                      >
                        Open Payslip A4
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Report a Discrepancy */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Report a time or payslip discrepancy</h2>
        </div>
        <form action={dispAction} className={styles.formGrid}>
          <input type="hidden" name="worker_id" value={myWorker.id} />
          <label className={styles.field}>
            <span className={styles.label}>Category</span>
            <select name="category" className={styles.select} defaultValue="payslip_discrepancy">
              <option value="payslip_discrepancy">Payslip calculation or deduction question</option>
              <option value="time_discrepancy">Missing or incorrect time log</option>
              <option value="other">Other payroll question</option>
            </select>
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Related statement (optional)</span>
            <select name="statement_id" className={styles.select} defaultValue="">
              <option value="">— General / Time entry —</option>
              {myStatements.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.statement_ref} (Net {formatPhp(st.net_pay_cents)})
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
            <span className={styles.label}>Details</span>
            <input
              name="description"
              className={styles.input}
              placeholder="Explain the missing punch, overtime date, or deduction question"
              required
            />
          </label>
          <div style={{ gridColumn: '1 / -1' }}>
            <button type="submit" className={styles.btnPrimary} disabled={dispPending}>
              {dispPending ? 'Submitting…' : 'Report Discrepancy to Payroll'}
            </button>
          </div>
        </form>
      </section>

      {/* My Time History */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>My recorded attendance ({mySegments.length})</h2>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Site · Task</th>
                <th>Times</th>
                <th className={styles.num}>Worked</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {mySegments.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '18px', color: '#6b685d' }}>
                    No attendance records linked yet.
                  </td>
                </tr>
              ) : (
                mySegments.slice(0, 30).map((s) => (
                  <tr key={s.id}>
                    <td><strong>{formatShortDate(s.work_date)}</strong></td>
                    <td>{s.project_code} · {s.work_code}</td>
                    <td>
                      {s.time_in_text} → {s.is_missing_checkout ? 'Needs confirmation' : s.time_out_text}
                    </td>
                    <td className={styles.num}>
                      {s.is_missing_checkout ? '—' : formatMinutesAsHours(s.worked_minutes)}
                    </td>
                    <td>{REVIEW_STATUS_LABELS[s.review_status]}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {myDisputes.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>My submitted discrepancies ({myDisputes.length})</h2>
          </div>
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px', fontSize: '0.88rem' }}>
            {myDisputes.map((d) => (
              <li key={d.id}>
                <strong>{d.dispute_ref}</strong> ({d.status}) — {d.description}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
