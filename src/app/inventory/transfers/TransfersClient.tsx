'use client';

import { useActionState, useState } from 'react';
import type { UserRole } from '@/domain/cashflow';
import { evaluateTransferBalance, formatInvUnit } from '@/domain/inventory';
import type { InventoryDataset } from '@/lib/inventory/dal';
import {
  dispatchTransferAction,
  receiveTransferBalanceAction,
  type InvActionState,
} from '../actions';
import styles from '@/app/estimates/estimates.module.css';
import inv from '../inventory.module.css';

const INIT_STATE: InvActionState = { ok: false };

export function TransfersClient({
  role,
  dataset,
  todayIso,
}: {
  role: UserRole;
  dataset: InventoryDataset;
  todayIso: string;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';

  const [selectedId, setSelectedId] = useState(dataset.transfers[0]?.id ?? '');
  const [showDispatchForm, setShowDispatchForm] = useState(false);
  const [showReceiveForm, setShowReceiveForm] = useState(false);

  const [dispState, dispAction, dispPending] = useActionState(dispatchTransferAction, INIT_STATE);
  const [recState, recAction, recPending] = useActionState(receiveTransferBalanceAction, INIT_STATE);

  const locMap = new Map(dataset.locations.map((l) => [l.id, l]));
  const itemMap = new Map(dataset.items.map((i) => [i.id, i]));

  const activeTransfer =
    dataset.transfers.find((t) => t.id === selectedId) ?? dataset.transfers[0] ?? null;

  const fromLoc = activeTransfer ? locMap.get(activeTransfer.from_location_id) : null;
  const toLoc = activeTransfer ? locMap.get(activeTransfer.to_location_id) : null;
  const activeItem = activeTransfer ? itemMap.get(activeTransfer.item_id) : null;

  const calc = activeTransfer
    ? evaluateTransferBalance({
        sourceBeforeQty: activeTransfer.before_from_qty,
        destBeforeQty: activeTransfer.before_to_qty,
        sentQty: activeTransfer.sent_qty,
        acceptedQty: activeTransfer.accepted_qty,
        heldAtDestQty: activeTransfer.held_qty,
        approvedLossQty: activeTransfer.loss_qty,
      })
    : null;

  const unit = activeTransfer?.unit_snapshot ?? activeItem?.issue_unit ?? 'bag';
  const totalCompany = calc && calc.valid ? calc.companyTotalBefore : 0;
  const pct = (val: number) => (totalCompany > 0 ? `${Math.max(4, (val / totalCompany) * 100)}%` : '0%');

  const sourceAfterDispatch = calc && calc.valid ? calc.sourceAfterDispatch : 0;
  const inTransit = calc && calc.valid ? calc.inTransitQty : 0;
  const destAfterReceipt = calc && calc.valid ? calc.destAfterReceipt : 0;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Transfer between sites</h1>
          <p className={styles.pageSub}>
            {activeTransfer
              ? `${activeTransfer.transfer_ref} / ${fromLoc?.name ?? 'Source'} to ${toLoc?.name ?? 'Destination'} · ${activeItem ? `${activeItem.name} (${unit}s)` : ''}`
              : 'Request → Approve → Dispatch → Receive → Reconcile'}
          </p>
        </div>

        <div className={styles.actions}>
          {activeTransfer && (
            <a
              href={`/api/inventory/forms/transfer-manifest?id=${activeTransfer.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.btnOutline}
            >
              View dispatch
            </a>
          )}
          {canEdit && activeTransfer && inTransit > 0 && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => setShowReceiveForm((v) => !v)}
            >
              Receive balance ›
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              className={styles.btnOutline}
              onClick={() => setShowDispatchForm((v) => !v)}
            >
              + New transfer
            </button>
          )}
        </div>
      </div>

      {dispState.error && <div className={styles.statusErr}>{dispState.error}</div>}
      {dispState.ok && <div className={styles.statusOk}>{dispState.message}</div>}
      {recState.error && <div className={styles.statusErr}>{recState.error}</div>}
      {recState.ok && <div className={styles.statusOk}>{recState.message}</div>}

      {/* Dispatch New Transfer Drawer */}
      {showDispatchForm && canEdit && (
        <section className={styles.panel} style={{ marginBottom: '18px' }}>
          <div className={styles.panelHead}>
            <h2>Dispatch inter-site transfer</h2>
          </div>
          <form
            action={async (fd) => {
              await dispAction(fd);
              setShowDispatchForm(false);
            }}
            className={styles.formGrid}
          >
            <label className={styles.field}>
              <span className={styles.label}>From location</span>
              <select
                name="from_location_id"
                className={styles.select}
                defaultValue={dataset.locations.find((l) => l.code === 'WH-MAIN')?.id ?? ''}
                required
              >
                {dataset.locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name} ({l.code})</option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>To location</span>
              <select
                name="to_location_id"
                className={styles.select}
                defaultValue={dataset.locations.find((l) => l.code === 'ST-CARMONA')?.id ?? ''}
                required
              >
                {dataset.locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name} ({l.code})</option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Material</span>
              <select
                name="item_id"
                className={styles.select}
                defaultValue={dataset.items.find((i) => i.material_code === 'A-01')?.id ?? ''}
                required
              >
                {dataset.items.map((i) => (
                  <option key={i.id} value={i.id}>{i.material_code} · {i.name}</option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Dispatch quantity</span>
              <input type="number" name="sent_qty" min="1" step="1" defaultValue="4" className={styles.input} required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Carrier &amp; vehicle</span>
              <input name="carrier_vehicle" className={styles.input} placeholder="Company L300 · NDB-4821" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Expected arrival</span>
              <input type="date" name="expected_arrival" defaultValue={todayIso} className={styles.input} />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={dispPending}>
                {dispPending ? 'Dispatching…' : 'Dispatch & Move to In-Transit'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Receive Partial Balance / Record Discrepancy Drawer */}
      {showReceiveForm && canEdit && activeTransfer && inTransit > 0 && (
        <section className={styles.panel} style={{ marginBottom: '18px' }}>
          <div className={styles.panelHead}>
            <h2>Receive balance or log discrepancy — {activeTransfer.transfer_ref}</h2>
          </div>
          <p className={styles.pageSub} style={{ marginBottom: '12px' }}>
            Remaining in transit: <strong>{formatInvUnit(inTransit, unit)}</strong>. Damaged arrivals
            enter destination hold rather than remaining in transit.
          </p>
          <form
            action={async (fd) => {
              await recAction(fd);
              setShowReceiveForm(false);
            }}
            className={styles.formGrid}
          >
            <input type="hidden" name="transfer_id" value={activeTransfer.id} />
            <label className={styles.field}>
              <span className={styles.label}>Accept usable now</span>
              <input
                type="number"
                name="accept_qty"
                min="0"
                max={inTransit}
                defaultValue={inTransit}
                className={styles.input}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Arrived damaged (destination hold)</span>
              <input type="number" name="held_qty" min="0" max={inTransit} defaultValue="0" className={styles.input} />
            </label>
            {isAdmin && (
              <label className={styles.field}>
                <span className={styles.label}>Approved loss (Admin only)</span>
                <input type="number" name="loss_qty" min="0" max={inTransit} defaultValue="0" className={styles.input} />
              </label>
            )}
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Discrepancy / evidence note</span>
              <input name="discrepancy_note" className={styles.input} placeholder="Receipt verified on site" />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={recPending}>
                {recPending ? 'Posting…' : 'Confirm Receipt & Reconcile'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* CONCEPT 03: Active Transfer KPI Cards + Conservation Stacked Bar Chart */}
      {activeTransfer && calc && calc.valid ? (
        <>
          <section className={styles.kpiGrid}>
            <article className={styles.panel}>
              <span className={styles.kpiLabel}>Dispatched</span>
              <strong className={styles.kpiValue}>{formatInvUnit(activeTransfer.sent_qty, unit)}</strong>
              <span className={styles.kpiHint}>From {fromLoc?.name ?? 'source'}</span>
            </article>
            <article className={styles.panel}>
              <span className={styles.kpiLabel}>Accepted</span>
              <strong className={styles.kpiValue}>{formatInvUnit(activeTransfer.accepted_qty, unit)}</strong>
              <span className={styles.kpiHint}>{toLoc?.name ?? 'destination'}</span>
            </article>
            <article className={styles.panel}>
              <span className={styles.kpiLabel}>In transit</span>
              <strong className={`${styles.kpiValue} ${inTransit > 0 ? styles.warn : styles.positive}`}>
                {formatInvUnit(inTransit, unit)}
              </strong>
              <span className={styles.kpiHint}>
                {inTransit > 0 ? 'Awaiting confirmation' : 'Fully reconciled'}
              </span>
            </article>
            <article className={`${styles.panel} ${styles.panelDark}`}>
              <span className={styles.kpiLabel}>Company quantity</span>
              <strong className={styles.kpiValue}>{formatInvUnit(totalCompany, unit)}</strong>
              <span className={styles.kpiHint}>Same before and after</span>
            </article>
          </section>

          {/* Concept 03: Where are the 50 bags? */}
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2>Where are the {formatInvUnit(totalCompany, unit)}?</h2>
              <div className={inv.stackLegend}>
                <span className={inv.legendItem}>
                  <span className={inv.swatchDark} /> {fromLoc?.name ?? 'Warehouse'}
                </span>
                <span className={inv.legendItem}>
                  <span className={inv.swatchGold} /> In transit
                </span>
                <span className={inv.legendItem}>
                  <span className={inv.swatchGreen} /> {toLoc?.name ?? 'Destination site'}
                </span>
              </div>
            </div>

            <div className={inv.stackChart}>
              <div className={inv.stackRow}>
                <span className={inv.stackLabel}>Before dispatch</span>
                <div className={inv.stackTrack}>
                  {activeTransfer.before_from_qty > 0 && (
                    <div className={inv.segDark} style={{ width: pct(activeTransfer.before_from_qty) }}>
                      {activeTransfer.before_from_qty}
                    </div>
                  )}
                  {activeTransfer.before_to_qty > 0 && (
                    <div className={inv.segGreen} style={{ width: pct(activeTransfer.before_to_qty) }}>
                      {activeTransfer.before_to_qty}
                    </div>
                  )}
                </div>
              </div>

              <div className={inv.stackRow}>
                <span className={inv.stackLabel}>After dispatch</span>
                <div className={inv.stackTrack}>
                  {sourceAfterDispatch > 0 && (
                    <div className={inv.segDark} style={{ width: pct(sourceAfterDispatch) }}>
                      {sourceAfterDispatch}
                    </div>
                  )}
                  <div className={inv.segGold} style={{ width: pct(activeTransfer.sent_qty) }}>
                    {activeTransfer.sent_qty}
                  </div>
                  {activeTransfer.before_to_qty > 0 && (
                    <div className={inv.segGreen} style={{ width: pct(activeTransfer.before_to_qty) }}>
                      {activeTransfer.before_to_qty}
                    </div>
                  )}
                </div>
              </div>

              <div className={inv.stackRow}>
                <span className={`${inv.stackLabel} ${inv.stackLabelBold}`}>
                  {inTransit > 0 ? 'After partial receipt' : 'After final receipt'}
                </span>
                <div className={inv.stackTrack}>
                  {sourceAfterDispatch > 0 && (
                    <div className={inv.segDark} style={{ width: pct(sourceAfterDispatch) }}>
                      {sourceAfterDispatch}
                    </div>
                  )}
                  {inTransit > 0 && (
                    <div className={inv.segGold} style={{ width: pct(inTransit) }}>
                      {inTransit}
                    </div>
                  )}
                  {destAfterReceipt > 0 && (
                    <div className={inv.segGreen} style={{ width: pct(destAfterReceipt) }}>
                      {destAfterReceipt}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Concept 03: Gold discrepancy callout when quantities remain in transit */}
          {inTransit > 0 && (
            <section className={inv.goldBanner} role="status">
              <div>
                <h3>
                  {toLoc?.name ?? 'Destination'} must account for the remaining{' '}
                  {formatInvUnit(inTransit, unit)}
                </h3>
                <p>
                  Keep them in transit until the receiver confirms arrival or records a discrepancy.
                </p>
                <p className={inv.goldBannerSub}>
                  If all remaining {formatInvUnit(inTransit, unit)} are accepted, the destination
                  will hold {formatInvUnit(destAfterReceipt + inTransit, unit)} and{' '}
                  {fromLoc?.name ?? 'source'} will hold {formatInvUnit(sourceAfterDispatch, unit)}.
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  className={styles.btnOutline}
                  style={{ background: '#fff' }}
                  onClick={() => setShowReceiveForm(true)}
                >
                  Report discrepancy
                </button>
              )}
            </section>
          )}
        </>
      ) : (
        <section className={styles.panel}>
          <p className={styles.pageSub}>
            No inter-site transfers yet. Click &ldquo;+ New transfer&rdquo; above to dispatch stock
            between registered locations.
          </p>
        </section>
      )}

      {/* All Transfers Table */}
      {dataset.transfers.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>All site transfers ({dataset.transfers.length})</h2>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Transfer ID</th>
                  <th>Route</th>
                  <th>Material</th>
                  <th className={styles.num}>Sent</th>
                  <th className={styles.num}>Accepted</th>
                  <th className={styles.num}>In transit</th>
                  <th>Status</th>
                  <th>Manifest</th>
                </tr>
              </thead>
              <tbody>
                {dataset.transfers.map((t) => {
                  const f = locMap.get(t.from_location_id);
                  const to = locMap.get(t.to_location_id);
                  const it = itemMap.get(t.item_id);
                  const rem = t.sent_qty - t.accepted_qty - t.held_qty - t.loss_qty;
                  return (
                    <tr
                      key={t.id}
                      style={{
                        background: activeTransfer?.id === t.id ? '#faf6ea' : undefined,
                        cursor: 'pointer',
                      }}
                      onClick={() => setSelectedId(t.id)}
                    >
                      <td><strong>{t.transfer_ref}</strong></td>
                      <td>{f?.name ?? ''} → {to?.name ?? ''}</td>
                      <td>{it ? `${it.material_code} ${it.name}` : ''}</td>
                      <td className={styles.num}>{formatInvUnit(t.sent_qty, t.unit_snapshot)}</td>
                      <td className={styles.num}>{formatInvUnit(t.accepted_qty, t.unit_snapshot)}</td>
                      <td className={styles.num}><strong>{rem}</strong></td>
                      <td>{t.status.replaceAll('_', ' ')}</td>
                      <td>
                        <a
                          href={`/api/inventory/forms/transfer-manifest?id=${t.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${styles.btnOutline} ${styles.btnSmall}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          Manifest A4
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <p style={{ fontSize: '0.82rem', color: '#6b685d', margin: '4px 0 0' }}>
        <strong>Transfer conservation rule:</strong> In-transit stock counts once in the company
        total and is unavailable for issue at either site until received or reconciled.
      </p>
    </>
  );
}
