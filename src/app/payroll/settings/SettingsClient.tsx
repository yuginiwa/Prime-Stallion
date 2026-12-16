'use client';

import { useActionState, useState } from 'react';
import { formatPhp, type UserRole } from '@/domain/cashflow';
import {
  ENGAGEMENT_LABELS,
  previewRosterImport,
  type RosterImportRow,
} from '@/domain/payroll';
import type { PayrollDataset } from '@/lib/payroll/dal';
import {
  revokeAssignmentAction,
  saveAdvanceAction,
  saveAssignmentAction,
  savePayRuleAction,
  saveWorkerAction,
  saveWorkerRateAction,
  type PayActionState,
} from '../actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: PayActionState = { ok: false };

export function SettingsClient({
  role,
  dataset,
  todayIso,
}: {
  role: UserRole;
  dataset: PayrollDataset;
  todayIso: string;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';

  const [csvText, setCsvText] = useState('');
  const [wState, wAction, wPending] = useActionState(saveWorkerAction, INIT_STATE);
  const [rState, rAction, rPending] = useActionState(saveWorkerRateAction, INIT_STATE);
  const [asgState, asgAction, asgPending] = useActionState(saveAssignmentAction, INIT_STATE);
  const [revAsgState, revAsgAction, revAsgPending] = useActionState(
    revokeAssignmentAction,
    INIT_STATE,
  );
  const [ruleState, ruleAction, rulePending] = useActionState(savePayRuleAction, INIT_STATE);
  const [advState, advAction, advPending] = useActionState(saveAdvanceAction, INIT_STATE);

  const workerMap = new Map(dataset.workers.map((w) => [w.id, w]));

  // P01: Live Roster CSV Import Preview (flags duplicate IDs & missing rates before saving!)
  const parsedCsvRows: RosterImportRow[] = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [employeeCode = '', fullName = '', trade = '', projectCode = '', ratePhp = ''] =
        line.split(',').map((c) => c.trim());
      return {
        employeeCode,
        fullName,
        trade,
        projectCode,
        dailyRateCents: ratePhp ? Math.round(Number(ratePhp) * 100) : undefined,
      };
    });

  const importPreview =
    parsedCsvRows.length > 0
      ? previewRosterImport(
          parsedCsvRows,
          dataset.workers.map((w) => w.employee_code),
        )
      : null;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Payroll roster, rates, rules &amp; advances</h1>
          <p className={styles.pageSub}>
            Clean production start — register your real employees, dated compensation rate versions
            (P10), site assignments (P24), official Philippine NWPC/DOLE rule references (P23), and
            authorized cash advances (P13).
          </p>
        </div>
      </div>

      {wState.error && <div className={styles.statusErr}>{wState.error}</div>}
      {wState.ok && <div className={styles.statusOk}>{wState.message}</div>}
      {rState.error && <div className={styles.statusErr}>{rState.error}</div>}
      {rState.ok && <div className={styles.statusOk}>{rState.message}</div>}
      {asgState.error && <div className={styles.statusErr}>{asgState.error}</div>}
      {asgState.ok && <div className={styles.statusOk}>{asgState.message}</div>}
      {revAsgState.error && <div className={styles.statusErr}>{revAsgState.error}</div>}
      {revAsgState.ok && <div className={styles.statusOk}>{revAsgState.message}</div>}
      {ruleState.error && <div className={styles.statusErr}>{ruleState.error}</div>}
      {ruleState.ok && <div className={styles.statusOk}>{ruleState.message}</div>}
      {advState.error && <div className={styles.statusErr}>{advState.error}</div>}
      {advState.ok && <div className={styles.statusOk}>{advState.message}</div>}

      {/* 1. Worker Roster */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Employee &amp; crew roster ({dataset.workers.length})</h2>
        </div>

        <div className={styles.tableWrap} style={{ marginBottom: '16px' }}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Employee ID</th>
                <th>Full Name &amp; Trade</th>
                <th>Engagement / Pay Group</th>
                <th>Payout Channel</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {dataset.workers.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '18px', color: '#6b685d' }}>
                    No workers registered yet. Add your first employee below.
                  </td>
                </tr>
              ) : (
                dataset.workers.map((w) => (
                  <tr key={w.id}>
                    <td><strong>{w.employee_code}</strong></td>
                    <td>
                      <strong>{w.full_name}</strong>
                      {w.trade && <div style={{ fontSize: '0.78rem', color: '#6b685d' }}>{w.trade}</div>}
                    </td>
                    <td>
                      {ENGAGEMENT_LABELS[w.engagement_type]}
                      <div style={{ fontSize: '0.78rem', color: '#6b685d' }}>{w.pay_group}</div>
                    </td>
                    <td>
                      {w.payment_channel_default}
                      {w.bank_account_masked ? ` · ${w.bank_name} ${w.bank_account_masked}` : ''}
                    </td>
                    <td>{w.is_active ? 'Active' : 'Inactive'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {canEdit && (
          <form action={wAction} className={styles.formGrid}>
            <label className={styles.field}>
              <span className={styles.label}>Employee ID (unique)</span>
              <input name="employee_code" className={styles.input} placeholder="e.g. EMP-001" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Full name</span>
              <input name="full_name" className={styles.input} placeholder="Juan Dela Cruz" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Trade / role</span>
              <input name="trade" className={styles.input} placeholder="Mason, Tile Setter, Foreman" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Engagement classification</span>
              <select name="engagement_type" className={styles.select} defaultValue="daily_employee">
                <option value="daily_employee">Daily-paid employee</option>
                <option value="monthly_employee">Monthly-paid employee</option>
                <option value="piece_work_review">Piece-work (requires classification)</option>
                <option value="subcontractor_coord">Subcontractor crew (coordination only)</option>
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Default payout channel</span>
              <select name="payment_channel_default" className={styles.select} defaultValue="bank_transfer">
                <option value="bank_transfer">Bank transfer</option>
                <option value="ewallet">E-wallet (GCash / Maya)</option>
                <option value="cheque">Cheque</option>
                <option value="cash">Cash payroll</option>
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Masked bank / wallet (restricted)</span>
              <input name="bank_account_masked" className={styles.input} placeholder="e.g. ****4812" />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={wPending}>
                {wPending ? 'Saving…' : '+ Add Worker'}
              </button>
            </div>
          </form>
        )}

        {/* P01: CSV Import Duplicate Preview Checker */}
        {canEdit && (
          <div style={{ marginTop: '18px', paddingTop: '16px', borderTop: '1px solid #d6d4cb' }}>
            <label className={styles.field}>
              <span className={styles.label}>
                Roster CSV Pre-Import Validator (P01 — flags duplicate IDs &amp; missing rates before commit)
              </span>
              <textarea
                rows={3}
                className={styles.input}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={'EMP-001, Juan Dela Cruz, Mason, PS-001, 800'}
                style={{ fontFamily: 'monospace', fontSize: '0.84rem' }}
              />
            </label>
            {importPreview && (
              <div style={{ marginTop: '8px', fontSize: '0.84rem', display: 'grid', gap: '4px' }}>
                <div>
                  <strong>Ready to import:</strong> {importPreview.uniqueProfiles.length} unique worker(s)
                </div>
                {importPreview.flaggedDuplicates.map((d) => (
                  <div key={d.employeeCode} style={{ color: '#b42318', fontWeight: 700 }}>
                    Duplicate flagged: {d.reason}
                  </div>
                ))}
                {importPreview.flaggedWarnings.map((w, i) => (
                  <div key={`${w.employeeCode}-${i}`} style={{ color: '#9a6700' }}>
                    Warning ({w.employeeCode}): {w.reason}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Dated Worker Compensation Rates (Admin Only — P10) */}
      {isAdmin && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Dated compensation rate versions ({dataset.rates.length})</h2>
          </div>
          <p className={styles.pageSub} style={{ marginBottom: '12px' }}>
            Changing a rate mid-period preserves the earlier rate for prior work dates (P10).
          </p>
          {dataset.rates.length > 0 && (
            <div className={styles.tableWrap} style={{ marginBottom: '14px' }}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Worker</th>
                    <th>Basis</th>
                    <th className={styles.num}>Rate (PHP)</th>
                    <th className={styles.num}>Divisor / OT Mult</th>
                    <th>Effective From</th>
                    <th>Wage Order Ref</th>
                  </tr>
                </thead>
                <tbody>
                  {dataset.rates.map((r) => {
                    const w = workerMap.get(r.worker_id);
                    return (
                      <tr key={r.id}>
                        <td><strong>{w?.employee_code ?? ''}</strong> {w?.full_name ?? ''}</td>
                        <td>{r.pay_basis}</td>
                        <td className={styles.num}><strong>{formatPhp(r.daily_rate_cents)}</strong></td>
                        <td className={styles.num}>{r.hourly_divisor}h / {r.ot_ordinary_multiplier}x</td>
                        <td>{r.effective_from}</td>
                        <td>{r.wage_order_ref || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <form action={rAction} className={styles.formGrid}>
            <label className={styles.field}>
              <span className={styles.label}>Worker</span>
              <select name="worker_id" className={styles.select} required>
                {dataset.workers.map((w) => (
                  <option key={w.id} value={w.id}>{w.employee_code} · {w.full_name}</option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Daily / base rate (PHP)</span>
              <input name="daily_rate_php" className={styles.input} placeholder="e.g. 650.00" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Effective from date</span>
              <input type="date" name="effective_from" defaultValue={todayIso} className={styles.input} required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>NWPC Wage Order / approval reference</span>
              <input name="wage_order_ref" className={styles.input} placeholder="e.g. NWPC Region IV-A" />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={rPending || dataset.workers.length === 0}>
                {rPending ? 'Saving…' : 'Save Approved Rate Version'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 3. Site & Crew Assignments (with Access Revocation preserving history — P24) */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Site assignments ({dataset.assignments.length})</h2>
        </div>

        {dataset.assignments.length > 0 && (
          <div className={styles.tableWrap} style={{ marginBottom: '14px' }}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Worker</th>
                  <th>Project · Work Package</th>
                  <th>Shift</th>
                  <th>Status</th>
                  <th>Access Control (P24)</th>
                </tr>
              </thead>
              <tbody>
                {dataset.assignments.map((a) => {
                  const w = workerMap.get(a.worker_id);
                  return (
                    <tr key={a.id}>
                      <td><strong>{w?.employee_code ?? ''}</strong> {w?.full_name ?? ''}</td>
                      <td>{a.project_code} · {a.project_name} ({a.work_code})</td>
                      <td>{a.default_shift_start}–{a.default_shift_end}</td>
                      <td>{a.is_active ? 'Active' : `Ended ${a.effective_to ?? ''}`}</td>
                      <td>
                        {canEdit && a.is_active && (
                          <form action={revAsgAction}>
                            <input type="hidden" name="assignment_id" value={a.id} />
                            <button
                              type="submit"
                              className={`${styles.btnOutline} ${styles.btnSmall}`}
                              disabled={revAsgPending}
                            >
                              Revoke site access
                            </button>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {canEdit && dataset.workers.length > 0 && (
          <form action={asgAction} className={styles.formGrid}>
            <label className={styles.field}>
              <span className={styles.label}>Worker</span>
              <select name="worker_id" className={styles.select} required>
                {dataset.workers.map((w) => (
                  <option key={w.id} value={w.id}>{w.employee_code} · {w.full_name}</option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Project</span>
              <select name="cf_project_id" className={styles.select}>
                <option value="">Select project or enter code</option>
                {dataset.projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} · {p.name}</option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Work package</span>
              <input name="work_code" className={styles.input} placeholder="e.g. STR-01" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Crew / foreman</span>
              <input name="foreman_name" className={styles.input} placeholder="Site foreman name" />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={asgPending}>
                {asgPending ? 'Assigning…' : '+ Assign Worker to Site'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 4. Cash Advances / Vale & Verified Philippine Rule References */}
      {isAdmin && (
        <div className={styles.fieldGrid}>
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2>Cash advances / vale ({dataset.advances.length})</h2>
            </div>
            <p className={styles.pageSub} style={{ marginBottom: '12px' }}>
              Recoveries are capped at eligible balance and finalized only upon confirmed payout
              settlement (P13).
            </p>
            {dataset.advances.length > 0 && (
              <ul style={{ margin: '0 0 12px', paddingLeft: '18px', fontSize: '0.86rem' }}>
                {dataset.advances.map((a) => {
                  const w = workerMap.get(a.worker_id);
                  return (
                    <li key={a.id}>
                      <strong>{a.advance_ref}</strong> · {w?.employee_code}: Remaining{' '}
                      <strong>{formatPhp(Math.max(0, a.principal_cents - a.recovered_cents))}</strong>{' '}
                      of {formatPhp(a.principal_cents)} (Cap/run {formatPhp(a.installment_cap_cents)})
                    </li>
                  );
                })}
              </ul>
            )}
            <form action={advAction} className={styles.formGrid}>
              <label className={styles.field}>
                <span className={styles.label}>Worker</span>
                <select name="worker_id" className={styles.select} required>
                  {dataset.workers.map((w) => (
                    <option key={w.id} value={w.id}>{w.employee_code} · {w.full_name}</option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Principal (PHP)</span>
                <input name="principal_php" className={styles.input} placeholder="1000.00" required />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Max recovery / cutoff (PHP)</span>
                <input name="installment_cap_php" className={styles.input} placeholder="400.00" required />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Written authorization / legal review note</span>
                <input name="legal_basis_note" className={styles.input} placeholder="Signed vale schedule reviewed" />
              </label>
              <div style={{ gridColumn: '1 / -1' }}>
                <button type="submit" className={styles.btnOutline} disabled={advPending || dataset.workers.length === 0}>
                  {advPending ? 'Saving…' : 'Record Advance'}
                </button>
              </div>
            </form>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2>Philippine rule &amp; wage order references ({dataset.rules.length})</h2>
            </div>
            <p className={styles.pageSub} style={{ marginBottom: '12px' }}>
              No built-in statutory tax tables are fabricated. Record your verified NWPC Wage Order,
              DOLE, SSS, PhilHealth, Pag-IBIG, and BIR references before live release (P23).
            </p>
            {dataset.rules.length > 0 && (
              <ul style={{ margin: '0 0 12px', paddingLeft: '18px', fontSize: '0.86rem' }}>
                {dataset.rules.map((rl) => (
                  <li key={rl.id}>
                    <strong>{rl.rule_code}</strong> ({rl.category}) — {rl.source_reference} (eff.{' '}
                    {rl.effective_from})
                  </li>
                ))}
              </ul>
            )}
            <form action={ruleAction} className={styles.formGrid}>
              <label className={styles.field}>
                <span className={styles.label}>Rule code</span>
                <input name="rule_code" className={styles.input} placeholder="NWPC-R4A-2026" required />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Category</span>
                <select name="category" className={styles.select} defaultValue="wage_order">
                  <option value="wage_order">NWPC Wage Order</option>
                  <option value="overtime">Overtime &amp; Night Diff Policy</option>
                  <option value="holiday_calendar">Holiday Calendar</option>
                  <option value="sss">SSS Table Reference</option>
                  <option value="philhealth">PhilHealth Reference</option>
                  <option value="pagibig">Pag-IBIG Reference</option>
                  <option value="bir_withholding">BIR Withholding Reference</option>
                  <option value="allocation_policy">Employer Cost Allocation Policy</option>
                </select>
              </label>
              <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
                <span className={styles.label}>Official agency issuance / order reference</span>
                <input name="source_reference" className={styles.input} placeholder="Official NWPC / DOLE / agency circular ref" required />
              </label>
              <div style={{ gridColumn: '1 / -1' }}>
                <button type="submit" className={styles.btnOutline} disabled={rulePending}>
                  {rulePending ? 'Saving…' : 'Save Rule Reference'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
