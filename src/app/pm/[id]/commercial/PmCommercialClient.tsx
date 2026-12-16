'use client';

import Link from 'next/link';
import { useActionState, useState, useTransition } from 'react';
import { formatPhp, formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  computeCommercialSummary,
  computeMilestoneBillingStatus,
} from '@/domain/pm';
import type { PmProjectDetailDataset } from '@/lib/pm/dal';
import {
  createPmChangeOrderAction,
  createPmMilestoneAction,
  decidePmChangeOrderAction,
  submitMilestoneToFinanceAction,
  updateRemainingCostForecastAction,
  type PmActionResult,
} from '../../actions';
import styles from '@/app/estimates/estimates.module.css';
import pmStyles from '../../pm.module.css';

const initialResult: PmActionResult = { ok: false, message: '' };

export function PmCommercialClient({
  role,
  detail,
}: {
  role: UserRole;
  detail: PmProjectDetailDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';

  const [showAddMilestone, setShowAddMilestone] = useState(false);
  const [showAddCo, setShowAddCo] = useState(false);
  const [coMsg, setCoMsg] = useState('');
  const [isDecidingCo, startCo] = useTransition();

  const [remState, remAction, remPending] = useActionState(
    updateRemainingCostForecastAction,
    initialResult,
  );
  const [msState, msAction, msPending] = useActionState(createPmMilestoneAction, initialResult);
  const [billState, billAction, billPending] = useActionState(
    submitMilestoneToFinanceAction,
    initialResult,
  );
  const [coState, coAction, coPending] = useActionState(createPmChangeOrderAction, initialResult);

  const commercial = computeCommercialSummary({
    signedContractCents: detail.financePosition.approvedContractCents,
    approvedBudgetCents: detail.financePosition.approvedBudgetCents,
    paidCents: detail.financePosition.spentCents,
    openCommitmentsCents: detail.financePosition.unpaidCommitmentsCents,
    remainingUncommittedCents: detail.pm.remaining_uncommitted_cents,
  });

  const denom = Math.max(
    1,
    commercial.approvedBudgetCents,
    commercial.paidCents + commercial.openCommitmentsCents,
  );
  const paidBarPct = (commercial.paidCents / denom) * 100;
  const commBarPct = (commercial.openCommitmentsCents / denom) * 100;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>{detail.cf.name}</h1>
          <p className={styles.pageSub}>
            {detail.cf.code} / Cost review and billing · {formatShortDate(detail.todayIso)}{' '}
            {detail.todayIso.slice(0, 4)}
          </p>
        </div>

        <div className={styles.actions}>
          <Link href={`/cashflow/projects/${detail.cf.id}`} className={styles.btnOutline}>
            Open finance ledger ›
          </Link>
          {canEdit && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => setShowAddMilestone((v) => !v)}
            >
              {showAddMilestone ? 'Close' : '+ Add Milestone'}
            </button>
          )}
        </div>
      </div>

      {[remState, msState, billState, coState]
        .filter((s) => s.message)
        .map((s, i) => (
          <div key={i} className={s.ok ? styles.statusOk : styles.statusErr} role="status">
            {s.message}
          </div>
        ))}
      {coMsg && (
        <div className={styles.statusOk} role="status">
          {coMsg}
        </div>
      )}

      {/* Row 1: 4 Commercial KPI Cards (Mockup 04) */}
      <section className={styles.kpiGrid} aria-label="Commercial summary">
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Signed value</span>
          <strong className={styles.kpiValue}>
            {formatPhp(commercial.signedContractCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>Client contract (incl. approved COs)</span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Cost budget</span>
          <strong className={styles.kpiValue}>
            {formatPhp(commercial.approvedBudgetCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>Approved internally</span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Forecast final cost</span>
          <strong className={styles.kpiValue}>
            {formatPhp(commercial.forecastFinalCostCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>Paid + committed + remaining work</span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>
            {commercial.forecastVarianceCents > 0 ? 'Forecast overrun' : 'Forecast headroom'}
          </span>
          <strong
            className={`${styles.kpiValue} ${
              commercial.forecastVarianceCents > 0 ? styles.negative : styles.positive
            }`}
          >
            {formatPhp(Math.abs(commercial.forecastVarianceCents), { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>
            {commercial.forecastVarianceCents > 0 ? 'Review remaining work' : 'Within approved budget'}
          </span>
        </article>
      </section>

      {/* Row 2: 2-Column Split — Budget Use & Milestone Billing (Mockup 04) */}
      <div className={styles.fieldGrid}>
        <section className={styles.panel} aria-labelledby="budget-use-heading">
          <div className={styles.panelHead}>
            <h2 id="budget-use-heading">Budget use</h2>
            <strong style={{ color: '#8a5612', fontSize: '1.1rem' }}>
              {commercial.committedBudgetPct !== null ? `${commercial.committedBudgetPct}%` : 'Not set'}
            </strong>
          </div>

          <div className={pmStyles.segBar}>
            <div className={pmStyles.segDark} style={{ width: `${paidBarPct}%` }} />
            <div className={pmStyles.segGold} style={{ width: `${commBarPct}%` }} />
          </div>

          <div style={{ display: 'grid', gap: '8px', fontSize: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>● Paid costs (from Cash Flow)</span>
              <strong>{formatPhp(commercial.paidCents, { wholeOnly: true })}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#8a5612' }}>● Open commitments</span>
              <strong>{formatPhp(commercial.openCommitmentsCents, { wholeOnly: true })}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span className={styles.kpiHint}>● Uncommitted budget</span>
              <strong>{formatPhp(commercial.uncommittedBudgetCents, { wholeOnly: true })}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #eceae2', paddingTop: '8px' }}>
              <strong>Remaining work outside commitments</strong>
              <strong>{formatPhp(commercial.remainingUncommittedCents, { wholeOnly: true })}</strong>
            </div>
          </div>

          {commercial.forecastVarianceCents > 0 && (
            <div className={styles.statusErr}>
              <strong>Estimated costs exceed the remaining budget.</strong> Review which tasks
              account for the extra{' '}
              <strong>{formatPhp(commercial.forecastVarianceCents, { wholeOnly: true })}</strong>{' '}
              before approving more work.
            </div>
          )}

          {canEdit && (
            <form action={remAction} className={styles.actions} style={{ marginTop: '4px' }}>
              <input type="hidden" name="pm_project_id" value={detail.pm.id} />
              <label style={{ flex: '1 1 180px' }} className={styles.field}>
                Update remaining work estimate (PHP)
                <input
                  name="remaining_uncommitted_php"
                  inputMode="decimal"
                  defaultValue={(detail.pm.remaining_uncommitted_cents / 100).toString()}
                />
              </label>
              <button type="submit" className={`${styles.btnOutline} ${styles.btnSmall}`} style={{ alignSelf: 'end' }} disabled={remPending}>
                {remPending ? 'Saving…' : 'Update Forecast'}
              </button>
            </form>
          )}
        </section>

        {/* Milestone Billing Panel (Mockup 04 + P13 & P14) */}
        <section className={styles.panel} aria-labelledby="ms-billing-heading">
          <div className={styles.panelHead}>
            <h2 id="ms-billing-heading">Milestone billing</h2>
            <span className={styles.kpiHint}>Finance records cleared payments</span>
          </div>

          {showAddMilestone && canEdit && (
            <form action={msAction} className={styles.rowCard}>
              <input type="hidden" name="pm_project_id" value={detail.pm.id} />
              <div className={styles.fieldGrid}>
                <label className={styles.field}>
                  Code
                  <input name="milestone_code" required placeholder="e.g. BILL-03" />
                </label>
                <label className={styles.field}>
                  Title
                  <input name="title" required placeholder="e.g. Enclosure milestone verified" />
                </label>
                <label className={styles.field}>
                  Gross Amount (PHP)
                  <input name="gross_php" inputMode="decimal" required placeholder="200000" />
                </label>
                <label className={styles.field}>
                  Retention Withheld (PHP)
                  <input name="retention_php" inputMode="decimal" defaultValue="0" />
                </label>
                <label className={`${styles.field} ${styles.fieldFull}`}>
                  Evidence Note
                  <input name="evidence_note" placeholder="Engineering inspection sign-off & photos" />
                </label>
              </div>
              <button type="submit" className={`${styles.btnPrimary} ${styles.btnSmall}`} disabled={msPending}>
                {msPending ? 'Adding…' : 'Save Milestone'}
              </button>
            </form>
          )}

          {detail.milestones.length === 0 ? (
            <p className={styles.kpiHint}>
              No billing milestones configured yet. Add a milestone above to connect verified site
              progress to Cash Flow billing.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: '12px' }}>
              {detail.milestones.map((ms) => {
                const linkedOpen = ms.finance_open_item_id
                  ? detail.financeOpenItemsById[ms.finance_open_item_id]
                  : null;
                const clearedPaid = linkedOpen?.settledCents ?? 0;
                const billing = computeMilestoneBillingStatus({
                  grossCents: ms.gross_amount_cents,
                  retentionCents: linkedOpen?.retentionOutstandingCents ?? ms.retention_cents,
                  clearedPaidCents: clearedPaid,
                });

                return (
                  <div key={ms.id} className={styles.rowCard}>
                    <div className={styles.panelHead}>
                      <strong>
                        {ms.milestone_code} · {ms.title}
                      </strong>
                      <span
                        className={`${styles.badge} ${
                          linkedOpen?.derivedState === 'settled'
                            ? styles.badgeGreen
                            : linkedOpen?.derivedState === 'partially_paid'
                              ? styles.badgeAmber
                              : styles.badgeSlate
                        }`}
                      >
                        {linkedOpen
                          ? linkedOpen.derivedState.replace('_', ' ')
                          : ms.status.replace('_', ' ')}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gap: '5px', fontSize: '0.86rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Gross milestone</span>
                        <strong>{formatPhp(billing.grossCents, { wholeOnly: true })}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className={styles.kpiHint}>Retention withheld</span>
                        <strong>{formatPhp(billing.retentionCents, { wholeOnly: true })}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className={styles.kpiHint}>Currently collectible before payment</span>
                        <strong>{formatPhp(billing.collectibleBeforePaymentCents, { wholeOnly: true })}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className={styles.positive}>Payment cleared</span>
                        <strong className={styles.positive}>
                          {formatPhp(billing.clearedPaidCents, { wholeOnly: true })}
                        </strong>
                      </div>
                    </div>

                    <div className={pmStyles.stillDueBox}>
                      <span>Still due</span>
                      <span>{formatPhp(billing.stillDueCents, { wholeOnly: true })}</span>
                    </div>

                    <div className={styles.actions}>
                      {ms.finance_open_item_id ? (
                        <Link
                          href={`/cashflow/projects/${detail.cf.id}`}
                          className={`${styles.btnPrimary} ${styles.btnSmall}`}
                        >
                          Open linked billing in Cash Flow ›
                        </Link>
                      ) : isAdmin ? (
                        <form action={billAction}>
                          <input type="hidden" name="pm_project_id" value={detail.pm.id} />
                          <input type="hidden" name="milestone_id" value={ms.id} />
                          <button
                            type="submit"
                            className={`${styles.btnPrimary} ${styles.btnSmall}`}
                            disabled={billPending}
                          >
                            {billPending ? 'Submitting…' : 'Approve & Create Finance Billing'}
                          </button>
                        </form>
                      ) : (
                        <span className={styles.kpiHint}>Awaiting finance admin billing approval</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Change Orders (P12) */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <div>
            <h2>Change Orders &amp; Variations</h2>
            <p className={styles.kpiHint}>
              Pending change orders appear as exposure only — signed contract value and budget update
              only after explicit Admin approval.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              className={`${styles.btnOutline} ${styles.btnSmall}`}
              onClick={() => setShowAddCo((v) => !v)}
            >
              {showAddCo ? 'Close' : '+ Log Change Order'}
            </button>
          )}
        </div>

        {showAddCo && canEdit && (
          <form action={coAction} className={styles.fieldGrid3}>
            <input type="hidden" name="pm_project_id" value={detail.pm.id} />
            <label className={styles.field}>
              CO Code
              <input name="co_code" required placeholder="e.g. CO-01" />
            </label>
            <label className={styles.field}>
              Title
              <input name="title" required placeholder="e.g. Add 3×3m Gazebo" />
            </label>
            <label className={styles.field}>
              Scope Key (Duplicate Guard)
              <input name="scope_item_key" placeholder="e.g. gazebo-3x3" />
            </label>
            <label className={styles.field}>
              Contract Price Delta (±PHP)
              <input name="price_delta_php" inputMode="decimal" defaultValue="0" />
            </label>
            <label className={styles.field}>
              Internal Budget Delta (±PHP)
              <input name="budget_delta_php" inputMode="decimal" defaultValue="0" />
            </label>
            <label className={styles.field}>
              Schedule Extension (Days)
              <input name="time_delta_days" type="number" defaultValue="0" />
            </label>
            <div className={`${styles.actions} ${styles.fieldFull}`}>
              <button type="submit" className={styles.btnPrimary} disabled={coPending}>
                {coPending ? 'Saving…' : 'Submit Change Order (Pending)'}
              </button>
            </div>
          </form>
        )}

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Code &amp; Title</th>
                <th className={styles.num}>Price Impact</th>
                <th className={styles.num}>Budget Impact</th>
                <th className={styles.num}>Time</th>
                <th>Status</th>
                {isAdmin && <th>Decision</th>}
              </tr>
            </thead>
            <tbody>
              {detail.changeOrders.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 5} style={{ textAlign: 'center', padding: '20px' }}>
                    No change orders logged yet.
                  </td>
                </tr>
              ) : (
                detail.changeOrders.map((co) => (
                  <tr key={co.id}>
                    <td>
                      <strong>{co.co_code}</strong> · {co.title}
                      {co.scope_item_key && <div className={styles.kpiHint}>Scope key: {co.scope_item_key}</div>}
                    </td>
                    <td className={styles.num}>{formatPhp(co.price_delta_cents, { signed: true, wholeOnly: true })}</td>
                    <td className={styles.num}>{formatPhp(co.budget_delta_cents, { signed: true, wholeOnly: true })}</td>
                    <td className={styles.num}>{co.time_delta_days >= 0 ? `+${co.time_delta_days}d` : `${co.time_delta_days}d`}</td>
                    <td>
                      <span
                        className={`${styles.badge} ${
                          co.status === 'approved'
                            ? styles.badgeGreen
                            : co.status === 'rejected'
                              ? styles.badgeRed
                              : styles.badgeAmber
                        }`}
                      >
                        {co.status}
                      </span>
                    </td>
                    {isAdmin && (
                      <td>
                        {co.status === 'pending' ? (
                          <div className={styles.actions} style={{ gap: '6px' }}>
                            <button
                              type="button"
                              className={`${styles.btnPrimary} ${styles.btnSmall}`}
                              disabled={isDecidingCo}
                              onClick={() =>
                                startCo(async () => {
                                  const res = await decidePmChangeOrderAction(detail.pm.id, co.id, 'approved');
                                  setCoMsg(res.message);
                                })
                              }
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              className={`${styles.btnOutline} ${styles.btnSmall}`}
                              disabled={isDecidingCo}
                              onClick={() =>
                                startCo(async () => {
                                  const res = await decidePmChangeOrderAction(detail.pm.id, co.id, 'rejected');
                                  setCoMsg(res.message);
                                })
                              }
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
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
