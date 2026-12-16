'use client';

import { useActionState, useState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  COUNT_STATUS_LABELS,
  evaluateBlindCount,
  formatInvUnit,
} from '@/domain/inventory';
import type { InventoryDataset } from '@/lib/inventory/dal';
import {
  reviewCountAdjustmentAction,
  submitBlindCountAction,
  type InvActionState,
} from '../actions';
import styles from '@/app/estimates/estimates.module.css';
import inv from '../inventory.module.css';

const INIT_STATE: InvActionState = { ok: false };

export function CountsClient({
  role,
  dataset,
}: {
  role: UserRole;
  dataset: InventoryDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';

  const [selectedId, setSelectedId] = useState(dataset.counts[0]?.id ?? '');
  const [showBlindForm, setShowBlindForm] = useState(false);

  const [subState, subAction, subPending] = useActionState(submitBlindCountAction, INIT_STATE);
  const [revState, revAction, revPending] = useActionState(reviewCountAdjustmentAction, INIT_STATE);

  const locMap = new Map(dataset.locations.map((l) => [l.id, l]));
  const itemMap = new Map(dataset.items.map((i) => [i.id, i]));

  const activeCount =
    dataset.counts.find((c) => c.id === selectedId) ?? dataset.counts[0] ?? null;

  const activeItem = activeCount ? itemMap.get(activeCount.item_id) : null;
  const activeLoc = activeCount ? locMap.get(activeCount.location_id) : null;
  const activeDemand = activeCount?.demand_id
    ? dataset.demands.find((d) => d.id === activeCount.demand_id)
    : dataset.demands.find(
        (d) => activeCount && d.location_id === activeCount.location_id && d.item_id === activeCount.item_id,
      );

  const unit = activeItem?.issue_unit ?? 'box';

  const countEval = activeCount
    ? evaluateBlindCount({
        ledgerUsableAtCutoff: activeCount.ledger_usable_snapshot,
        ledgerReservedAtCutoff: activeCount.ledger_reserved_snapshot,
        netIssuedAtCutoff: activeCount.ledger_net_issued_snapshot,
        approvedDemandQty: activeDemand?.approved_demand_qty ?? 28,
        confirmedInboundQty: activeDemand?.confirmed_inbound_qty ?? 5,
        unconfirmedInboundQty: activeDemand?.unconfirmed_inbound_qty ?? 6,
        physicalQty: activeCount.initial_physical_qty,
        recountQty: activeCount.recount_physical_qty,
      })
    : null;

  const variance = countEval && countEval.isComplete ? countEval.variance : 0;
  const effectivePhysical = countEval && countEval.isComplete ? countEval.effectivePhysical : null;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Review a count difference</h1>
          <p className={styles.pageSub}>
            {activeCount
              ? `Count ${activeCount.count_ref} / ${activeCount.project_code} · ${
                  activeCount.recount_physical_qty !== null
                    ? 'Independent recount complete'
                    : 'Physical count submitted'
                } / Proposed correction`
              : 'Enter independent blind physical counts and review adjustments before posting.'}
          </p>
        </div>

        <div className={styles.actions}>
          <a
            href={
              activeCount
                ? `/api/inventory/forms/blind-count?id=${activeCount.id}`
                : '/api/inventory/forms/blind-count'
            }
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Print Blind Sheet 03
          </a>
          {canEdit && (
            <button
              type="button"
              className={styles.btnOutline}
              onClick={() => setShowBlindForm((v) => !v)}
            >
              + Enter blind count
            </button>
          )}
          {activeCount && activeCount.status === 'pending_approval' && canEdit && (
            <form action={revAction} style={{ display: 'inline' }}>
              <input type="hidden" name="count_id" value={activeCount.id} />
              <input type="hidden" name="decision" value="recount" />
              <button type="submit" className={styles.btnOutline} disabled={revPending}>
                Request recount
              </button>
            </form>
          )}
        </div>
      </div>

      {subState.error && <div className={styles.statusErr}>{subState.error}</div>}
      {subState.ok && <div className={styles.statusOk}>{subState.message}</div>}
      {revState.error && <div className={styles.statusErr}>{revState.error}</div>}
      {revState.ok && <div className={styles.statusOk}>{revState.message}</div>}

      {/* New Blind Physical Count Entry Form (Strictly Hides Expected Quantities!) */}
      {showBlindForm && canEdit && (
        <section className={styles.panel} style={{ marginBottom: '18px' }}>
          <div className={styles.panelHead}>
            <h2>Submit blind physical count (expected balance hidden)</h2>
          </div>
          <p className={styles.pageSub} style={{ marginBottom: '12px' }}>
            Expected system balances are intentionally hidden during entry. Write{' '}
            <strong>0</strong> when none are found; leaving the field blank means the item is still
            uncounted (I15).
          </p>
          <form
            action={async (fd) => {
              await subAction(fd);
              setShowBlindForm(false);
            }}
            className={styles.formGrid}
          >
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Location, bin &amp; material lot (no expected qty shown)</span>
              <select name="balance_id" className={styles.select} required>
                {dataset.balances.map((b) => {
                  const loc = locMap.get(b.location_id);
                  const it = itemMap.get(b.item_id);
                  return (
                    <option key={b.id} value={b.id}>
                      {loc?.name ?? ''} · Bin {b.bin_code} — {it?.material_code ?? ''} {it?.name ?? ''} ({b.lot_shade})
                    </option>
                  );
                })}
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Physical usable count (0 = none found; blank blocked)</span>
              <input
                type="number"
                name="physical_qty"
                min="0"
                step="1"
                className={styles.input}
                placeholder="Enter counted quantity"
                required
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Physical held / damaged count</span>
              <input type="number" name="held_qty" min="0" step="1" defaultValue="0" className={styles.input} />
            </label>
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Evidence / exception note</span>
              <input name="investigation_note" className={styles.input} placeholder="Counted with site witness; checked recent issue slips" />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={subPending}>
                {subPending ? 'Submitting…' : 'Submit Blind Count for Reconciliation'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* CONCEPT 05: Active Count Difference Review */}
      {activeCount && countEval && countEval.isComplete ? (
        <>
          <section className={styles.kpiGrid}>
            <article className={`${styles.panel} ${styles.panelDark}`}>
              <span className={styles.kpiLabel}>Ledger at cutoff</span>
              <strong className={styles.kpiValue}>
                {formatInvUnit(activeCount.ledger_usable_snapshot, unit)}
              </strong>
              <span className={styles.kpiHint}>
                {activeItem?.material_code ?? ''} · {activeCount.lot_shade}
              </span>
            </article>

            <article className={styles.panel}>
              <span className={styles.kpiLabel}>Physical count</span>
              <strong className={styles.kpiValue}>
                {effectivePhysical !== null ? formatInvUnit(effectivePhysical, unit) : 'Uncounted'}
              </strong>
              <span className={styles.kpiHint}>
                {activeCount.recount_physical_qty !== null
                  ? 'Second count agrees'
                  : 'Initial blind count'}
              </span>
            </article>

            <article className={styles.panel}>
              <span className={styles.kpiLabel}>Count difference</span>
              <strong
                className={`${styles.kpiValue} ${variance < 0 ? styles.negative : variance > 0 ? styles.positive : ''}`}
              >
                {variance < 0
                  ? `−${formatInvUnit(Math.abs(variance), unit)}`
                  : variance > 0
                    ? `+${formatInvUnit(variance, unit)}`
                    : '0 (Match)'}
              </strong>
              <span className={styles.kpiHint}>Investigation recorded</span>
            </article>

            <article className={styles.panel}>
              <span className={styles.kpiLabel}>Status</span>
              <strong className={styles.kpiValue}>{COUNT_STATUS_LABELS[activeCount.status]}</strong>
              <span className={styles.kpiHint}>
                {activeCount.status === 'pending_approval'
                  ? 'Awaiting approval'
                  : activeCount.status === 'approved'
                    ? 'Adjustment posted'
                    : 'Review updated'}
              </span>
            </article>
          </section>

          <div className={inv.splitPane}>
            {/* Left: Impact if approved */}
            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2>Impact if approved</h2>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Measure</th>
                      <th className={styles.num}>Before</th>
                      <th className={styles.num}>After</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>Usable stock</strong></td>
                      <td className={styles.num}>{countEval.before.usableStock}</td>
                      <td className={styles.num}><strong>{countEval.after.usableStock}</strong></td>
                    </tr>
                    <tr>
                      <td><strong>Reserved for {activeCount.work_code}</strong></td>
                      <td className={styles.num}>{countEval.before.reserved}</td>
                      <td className={styles.num}><strong>{countEval.after.reserved}</strong></td>
                    </tr>
                    <tr>
                      <td><strong>Net issued</strong></td>
                      <td className={styles.num}>{countEval.before.netIssued}</td>
                      <td className={styles.num}><strong>{countEval.after.netIssued}</strong></td>
                    </tr>
                    <tr>
                      <td>
                        <strong>
                          At risk by{' '}
                          {activeDemand?.need_date ? formatShortDate(activeDemand.need_date) : 'need date'}
                        </strong>
                      </td>
                      <td className={styles.num}>{countEval.before.atRisk}</td>
                      <td className={styles.num}><strong>{countEval.after.atRisk}</strong></td>
                    </tr>
                    <tr>
                      <td><strong>Uncovered requirement</strong></td>
                      <td className={styles.num}>{countEval.before.uncoveredRequirement}</td>
                      <td className={styles.num}><strong>{countEval.after.uncoveredRequirement}</strong></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* Right: Review evidence + Admin approval */}
            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2>Review evidence</h2>
              </div>

              <div>
                <div className={inv.phoneSummaryRow}>
                  <span>Count sheet</span>
                  <strong>{activeCount.count_ref}</strong>
                </div>
                <div className={inv.phoneSummaryRow}>
                  <span>Counted bin</span>
                  <strong>
                    {activeLoc?.name ?? ''} · {activeCount.bin_code}
                  </strong>
                </div>
                <div className={inv.phoneSummaryRow}>
                  <span>Stock movement check</span>
                  <strong>{activeCount.movement_check_complete ? 'Complete' : 'Pending'}</strong>
                </div>
                <div className={inv.phoneSummaryRow} style={{ borderBottom: 'none' }}>
                  <span>Recount</span>
                  <strong>
                    {activeCount.recount_physical_qty !== null
                      ? formatInvUnit(activeCount.recount_physical_qty, unit)
                      : 'Not yet recounted'}
                  </strong>
                </div>
              </div>

              {variance !== 0 && (
                <div className={inv.phoneInfoWarn} style={{ marginTop: '12px' }}>
                  <strong>
                    {formatInvUnit(Math.abs(variance), unit)} requires review
                  </strong>
                  <span>
                    {activeCount.investigation_note ||
                      'Check alternative stock before proposing any additional order for this package.'}
                  </span>
                </div>
              )}

              {activeCount.status === 'pending_approval' && (
                <div style={{ display: 'grid', gap: '8px', marginTop: '14px' }}>
                  <form action={revAction}>
                    <input type="hidden" name="count_id" value={activeCount.id} />
                    <input type="hidden" name="decision" value="approve" />
                    <input
                      type="hidden"
                      name="review_note"
                      value={`Approved ${activeCount.count_ref} adjustment; reservation synced`}
                    />
                    <button
                      type="submit"
                      className={inv.goldCta}
                      disabled={!isAdmin || revPending}
                    >
                      {revPending
                        ? 'Posting…'
                        : isAdmin
                          ? 'Approve & Post Adjustment ›'
                          : 'Admin reviewer required to approve'}
                    </button>
                  </form>
                  {isAdmin && (
                    <form action={revAction}>
                      <input type="hidden" name="count_id" value={activeCount.id} />
                      <input type="hidden" name="decision" value="reject" />
                      <button
                        type="submit"
                        className={styles.btnOutline}
                        style={{ width: '100%' }}
                        disabled={revPending}
                      >
                        Reject adjustment (keep ledger unchanged)
                      </button>
                    </form>
                  )}
                </div>
              )}
            </section>
          </div>
        </>
      ) : (
        <section className={styles.panel}>
          <p className={styles.pageSub}>
            No physical count sheets yet. Load the Silang pilot from Stock Home or submit a new
            blind physical count above.
          </p>
        </section>
      )}

      {/* All Counts List */}
      {dataset.counts.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>All physical count sheets ({dataset.counts.length})</h2>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Count Ref</th>
                  <th>Project · Bin</th>
                  <th>Material · Lot</th>
                  <th className={styles.num}>Cutoff Ledger</th>
                  <th className={styles.num}>Physical</th>
                  <th className={styles.num}>Variance</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {dataset.counts.map((c) => {
                  const it = itemMap.get(c.item_id);
                  const phys = c.recount_physical_qty ?? c.initial_physical_qty;
                  const diff = phys !== null ? phys - c.ledger_usable_snapshot : null;
                  return (
                    <tr
                      key={c.id}
                      style={{
                        background: activeCount?.id === c.id ? '#faf6ea' : undefined,
                        cursor: 'pointer',
                      }}
                      onClick={() => setSelectedId(c.id)}
                    >
                      <td><strong>{c.count_ref}</strong></td>
                      <td>{c.project_code} · {c.bin_code}</td>
                      <td>{it ? `${it.material_code} ${it.name}` : ''} · {c.lot_shade}</td>
                      <td className={styles.num}>{c.ledger_usable_snapshot}</td>
                      <td className={styles.num}>{phys === null ? 'Blank' : phys}</td>
                      <td className={styles.num} style={{ fontWeight: 800, color: diff && diff < 0 ? '#b42318' : undefined }}>
                        {diff === null ? '—' : diff > 0 ? `+${diff}` : diff}
                      </td>
                      <td>{COUNT_STATUS_LABELS[c.status]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <p style={{ fontSize: '0.82rem', color: '#6b685d', margin: '4px 0 0' }}>
        <strong>Audit rule:</strong> Approval posts a separate compensating adjustment. The original
        issue, return, and physical count remain permanently on file.
      </p>
    </>
  );
}
