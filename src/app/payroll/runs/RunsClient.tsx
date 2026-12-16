'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatPhp, formatShortDate, type UserRole } from '@/domain/cashflow';
import { RUN_STATUS_LABELS, formatMinutesAsHours } from '@/domain/payroll';
import type { PayrollDataset } from '@/lib/payroll/dal';
import {
  createAndCalculatePayRunAction,
  createPayAdjustmentAction,
  transitionPayRunAction,
  type PayActionState,
} from '../actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: PayActionState = { ok: false };

export function RunsClient({
  userId,
  role,
  dataset,
  todayIso,
}: {
  userId: string;
  role: UserRole;
  dataset: PayrollDataset;
  todayIso: string;
}) {
  const canPrepare = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';
  const [selectedRunId, setSelectedRunId] = useState(dataset.runs[0]?.id ?? '');
  const [showCreate, setShowCreate] = useState(dataset.runs.length === 0);
  const [adjustStmtId, setAdjustStmtId] = useState('');

  const [calcState, calcAction, calcPending] = useActionState(
    createAndCalculatePayRunAction,
    INIT_STATE,
  );
  const [transState, transAction, transPending] = useActionState(
    transitionPayRunAction,
    INIT_STATE,
  );
  const [adjState, adjAction, adjPending] = useActionState(createPayAdjustmentAction, INIT_STATE);

  if (!canPrepare) {
    return (
      <section className={styles.panel}>
        <h1>Payroll register (Restricted)</h1>
        <p className={styles.pageSub}>
          Payroll calculations and multi-employee pay runs are restricted to authorized Payroll
          staff. Employees can view their own statements in{' '}
          <Link href="/me/payslips" style={{ fontWeight: 700, color: '#1c4e80' }}>
            My Payslips ›
          </Link>
        </p>
      </section>
    );
  }

  const workerMap = new Map(dataset.workers.map((w) => [w.id, w]));
  const activeRun = dataset.runs.find((r) => r.id === selectedRunId) ?? dataset.runs[0] ?? null;
  const runStatements = activeRun
    ? dataset.statements.filter((s) => s.run_id === activeRun.id)
    : [];

  // Aggregate project labor cost across all statements in activeRun
  const projectTotals = new Map<
    string,
    { projectCode: string; projectName: string; workCode: string; earningsCents: number; empCostCents: number; totalCents: number }
  >();
  for (const st of runStatements) {
    for (const sp of st.project_splits_json) {
      const k = `${sp.projectCode}::${sp.workCode}`;
      const cur = projectTotals.get(k) ?? {
        projectCode: sp.projectCode,
        projectName: sp.projectName,
        workCode: sp.workCode,
        earningsCents: 0,
        empCostCents: 0,
        totalCents: 0,
      };
      cur.earningsCents += sp.earningsCents;
      cur.empCostCents += sp.employerCostCents;
      cur.totalCents += sp.totalProjectLaborCents;
      projectTotals.set(k, cur);
    }
  }

  const isOwnPreparedRun = activeRun ? activeRun.preparer_id === userId : false;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Payroll runs &amp; project allocation</h1>
          <p className={styles.pageSub}>
            Calculate one statement per employee across sites using date-effective rates. Locking a
            run requires a second authorized approver (P16) and creates a Cash Flow forecast only.
          </p>
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={() => setShowCreate((v) => !v)}
          >
            {showCreate ? 'Hide calculator' : '+ Prepare pay run'}
          </button>
          <a href="/api/payroll/export?kind=register" className={styles.btnOutline}>
            Export Register CSV
          </a>
        </div>
      </div>

      {calcState.error && <div className={styles.statusErr}>{calcState.error}</div>}
      {calcState.ok && <div className={styles.statusOk}>{calcState.message}</div>}
      {transState.error && <div className={styles.statusErr}>{transState.error}</div>}
      {transState.ok && <div className={styles.statusOk}>{transState.message}</div>}
      {adjState.error && <div className={styles.statusErr}>{adjState.error}</div>}
      {adjState.ok && <div className={styles.statusOk}>{adjState.message}</div>}

      {/* Prepare Pay Run Form */}
      {showCreate && (
        <section className={styles.panel} style={{ marginBottom: '18px' }}>
          <div className={styles.panelHead}>
            <h2>Prepare &amp; calculate payroll draft</h2>
          </div>
          <p className={styles.pageSub} style={{ marginBottom: '12px' }}>
            Uses approved date-effective worker rates (P10) and caps advance recovery at each
            worker&apos;s eligible balance (P13). Zero fabricated statutory tables — enter only
            verified authorized deductions.
          </p>
          <form
            action={async (fd) => {
              await calcAction(fd);
              setShowCreate(false);
            }}
            className={styles.formGrid}
          >
            <label className={styles.field}>
              <span className={styles.label}>Pay group</span>
              <input name="pay_group" className={styles.input} defaultValue="Weekly Daily-Paid" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Cutoff start</span>
              <input type="date" name="period_start" className={styles.input} defaultValue={todayIso} required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Cutoff end</span>
              <input type="date" name="period_end" className={styles.input} defaultValue={todayIso} required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Payday</span>
              <input type="date" name="payday" className={styles.input} defaultValue={todayIso} required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Authorized employee deduction / cutoff (PHP, optional)</span>
              <input name="default_deduction_php" className={styles.input} defaultValue="0" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Employer share cost / cutoff (PHP, optional)</span>
              <input name="default_employer_cost_php" className={styles.input} defaultValue="0" />
            </label>
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Run notes / rule reference</span>
              <input name="notes" className={styles.input} placeholder="Verified attendance cutoff & NWPC rate reference" />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={calcPending}>
                {calcPending ? 'Calculating…' : 'Calculate Draft Pay Run'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Active Pay Run Detail */}
      {activeRun ? (
        <>
          <section className={styles.kpiGrid}>
            <article className={`${styles.panel} ${styles.panelDark}`}>
              <span className={styles.kpiLabel}>{activeRun.run_ref} · Net take-home due</span>
              <strong className={styles.kpiValue}>{formatPhp(activeRun.total_net_cents)}</strong>
              <span className={styles.kpiHint}>
                Status: {RUN_STATUS_LABELS[activeRun.status]} · Payday {formatShortDate(activeRun.payday)}
              </span>
            </article>
            <article className={styles.panel}>
              <span className={styles.kpiLabel}>Gross earnings</span>
              <strong className={styles.kpiValue}>{formatPhp(activeRun.total_gross_cents)}</strong>
              <span className={styles.kpiHint}>
                Deductions −{formatPhp(activeRun.total_deductions_cents)} · Advances −
                {formatPhp(activeRun.total_advance_recovery_cents)}
              </span>
            </article>
            <article className={styles.panel}>
              <span className={styles.kpiLabel}>Project labor cost</span>
              <strong className={styles.kpiValue}>
                {formatPhp(activeRun.total_gross_cents + activeRun.total_employer_cost_cents)}
              </strong>
              <span className={styles.kpiHint}>
                Includes employer share {formatPhp(activeRun.total_employer_cost_cents)}
              </span>
            </article>
            <article className={styles.panel}>
              <span className={styles.kpiLabel}>Open exceptions</span>
              <strong className={`${styles.kpiValue} ${activeRun.exception_count > 0 ? styles.negative : styles.positive}`}>
                {activeRun.exception_count}
              </strong>
              <span className={styles.kpiHint}>
                {activeRun.exception_count > 0
                  ? 'Resolve in Attendance Review before locking'
                  : 'Clear for second-person approval'}
              </span>
            </article>
          </section>

          {/* Approval Controls (Enforces Two-Person Separation P16) */}
          {activeRun.status === 'in_review' && (
            <section className={styles.panel} style={{ marginBottom: '18px' }}>
              <div className={styles.panelHead}>
                <h2>Two-person approval &amp; lock ({activeRun.run_ref})</h2>
              </div>
              <p className={styles.pageSub} style={{ marginBottom: '12px' }}>
                {isOwnPreparedRun
                  ? 'You prepared this payroll run. A second authorized Admin must sign in to approve and lock it (P16).'
                  : 'Locking freezes source time revisions, creates a Cash Flow forecast only, and releases statements to Finance.'}
              </p>
              <div className={styles.actions}>
                <form action={transAction}>
                  <input type="hidden" name="run_id" value={activeRun.id} />
                  <input type="hidden" name="run_action" value="approve_and_lock" />
                  <button
                    type="submit"
                    className={styles.btnPrimary}
                    disabled={!isAdmin || isOwnPreparedRun || transPending || activeRun.exception_count > 0}
                  >
                    {transPending ? 'Locking…' : 'Approve & Lock Pay Run'}
                  </button>
                </form>
                <form action={transAction}>
                  <input type="hidden" name="run_id" value={activeRun.id} />
                  <input type="hidden" name="run_action" value="return_draft" />
                  <button type="submit" className={styles.btnOutline} disabled={transPending}>
                    Return to Draft
                  </button>
                </form>
              </div>
            </section>
          )}

          {/* Employee Statements Table */}
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2>Employee statements ({runStatements.length})</h2>
              {['locked', 'submitted', 'partly_settled', 'reconciled', 'adjusted'].includes(activeRun.status) && (
                <Link href="/payroll/payments" className={`${styles.btnPrimary} ${styles.btnSmall}`}>
                  Open Finance Settlement ›
                </Link>
              )}
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Statement · Rev</th>
                    <th>Employee</th>
                    <th className={styles.num}>Hours (Reg / OT)</th>
                    <th className={styles.num}>Gross</th>
                    <th className={styles.num}>Ded / Adv</th>
                    <th className={styles.num}>Net Pay</th>
                    <th>Payment Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {runStatements.map((st) => {
                    const w = workerMap.get(st.worker_id);
                    return (
                      <tr key={st.id}>
                        <td>
                          <strong>{st.statement_ref}</strong> · R{st.revision_no}
                        </td>
                        <td>
                          <strong>{w?.employee_code ?? ''}</strong> {w?.full_name ?? ''}
                        </td>
                        <td className={styles.num}>
                          {formatMinutesAsHours(st.regular_minutes)} / {formatMinutesAsHours(st.overtime_minutes)}
                        </td>
                        <td className={styles.num}>{formatPhp(st.gross_cents)}</td>
                        <td className={styles.num}>
                          −{formatPhp(st.employee_deductions_cents + st.advance_recovery_cents)}
                        </td>
                        <td className={styles.num}><strong>{formatPhp(st.net_pay_cents)}</strong></td>
                        <td>{st.payment_status}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <a
                              href={`/api/payroll/forms/payslip?id=${st.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`${styles.btnOutline} ${styles.btnSmall}`}
                            >
                              Payslip A4
                            </a>
                            {isAdmin && activeRun.status !== 'draft' && activeRun.status !== 'in_review' && (
                              <button
                                type="button"
                                className={`${styles.btnOutline} ${styles.btnSmall}`}
                                onClick={() => setAdjustStmtId(adjustStmtId === st.id ? '' : st.id)}
                              >
                                Adjust (P21)
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Post-Lock Linked Adjustment Form (P21) */}
            {adjustStmtId && isAdmin && (
              <form
                action={async (fd) => {
                  await adjAction(fd);
                  setAdjustStmtId('');
                }}
                className={styles.formGrid}
                style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #d6d4cb' }}
              >
                <input type="hidden" name="statement_id" value={adjustStmtId} />
                <label className={styles.field}>
                  <span className={styles.label}>Revised net pay (PHP) — posts only delta</span>
                  <input name="revised_net_php" className={styles.input} placeholder="e.g. 3750.00" required />
                </label>
                <label className={styles.field}>
                  <span className={styles.label}>Approved adjustment reason</span>
                  <input name="adjustment_reason" className={styles.input} placeholder="Verified missed OT segment on locked period" required />
                </label>
                <div style={{ gridColumn: '1 / -1' }}>
                  <button type="submit" className={styles.btnPrimary} disabled={adjPending}>
                    {adjPending ? 'Posting…' : 'Create Linked Adjustment Revision'}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Project Cost Allocation Table */}
          {projectTotals.size > 0 && (
            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2>Project labor cost allocation (exact centavo reconciliation)</h2>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Project · Work Package</th>
                      <th className={styles.num}>Gross Earnings</th>
                      <th className={styles.num}>Allocated Employer Cost</th>
                      <th className={styles.num}>Total Project Labor Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from(projectTotals.values()).map((pt) => (
                      <tr key={`${pt.projectCode}-${pt.workCode}`}>
                        <td>
                          <strong>{pt.projectCode} · {pt.projectName}</strong> ({pt.workCode})
                        </td>
                        <td className={styles.num}>{formatPhp(pt.earningsCents)}</td>
                        <td className={styles.num}>{formatPhp(pt.empCostCents)}</td>
                        <td className={styles.num}><strong>{formatPhp(pt.totalCents)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      ) : (
        <section className={styles.panel}>
          <p className={styles.pageSub}>
            No payroll runs created yet. Record attendance in <strong>Today</strong>, verify
            exceptions in <strong>Review</strong>, then click <strong>+ Prepare pay run</strong>.
          </p>
        </section>
      )}

      {/* Pay Run History */}
      {dataset.runs.length > 1 && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>All pay runs ({dataset.runs.length})</h2>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Run Ref</th>
                  <th>Period</th>
                  <th>Payday</th>
                  <th className={styles.num}>Net Due</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {dataset.runs.map((r) => (
                  <tr
                    key={r.id}
                    style={{
                      cursor: 'pointer',
                      background: activeRun?.id === r.id ? '#faf6ea' : undefined,
                    }}
                    onClick={() => setSelectedRunId(r.id)}
                  >
                    <td><strong>{r.run_ref}</strong></td>
                    <td>{r.period_start} → {r.period_end}</td>
                    <td>{formatShortDate(r.payday)}</td>
                    <td className={styles.num}>{formatPhp(r.total_net_cents)}</td>
                    <td>{RUN_STATUS_LABELS[r.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
