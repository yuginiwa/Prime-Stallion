'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import { evaluateDemandAndSupply, formatInvUnit } from '@/domain/inventory';
import type { InventoryDataset } from '@/lib/inventory/dal';
import {
  updateDemandInboundAction,
  updateReservationAction,
  type InvActionState,
} from '../actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: InvActionState = { ok: false };

export function ReservationsClient({
  role,
  dataset,
}: {
  role: UserRole;
  dataset: InventoryDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [resvState, resvAction, resvPending] = useActionState(updateReservationAction, INIT_STATE);
  const [supState, supAction, supPending] = useActionState(updateDemandInboundAction, INIT_STATE);

  const itemMap = new Map(dataset.items.map((i) => [i.id, i]));
  const locMap = new Map(dataset.locations.map((l) => [l.id, l]));

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Reservations &amp; supply coverage</h1>
          <p className={styles.pageSub}>
            Allocate usable stock to approved work packages without double-subtracting reservations.
            Confirm or cancel unconfirmed inbound balances before proposing new orders.
          </p>
        </div>
        <div className={styles.actions}>
          <Link href="/procurement/requests" className={styles.btnOutline}>
            Procurement requests ›
          </Link>
        </div>
      </div>

      {resvState.error && <div className={styles.statusErr}>{resvState.error}</div>}
      {resvState.ok && <div className={styles.statusOk}>{resvState.message}</div>}
      {supState.error && <div className={styles.statusErr}>{supState.error}</div>}
      {supState.ok && <div className={styles.statusOk}>{supState.message}</div>}

      {/* Work Package Demand & Timing Gap Matrix (I06 / I07 / I08) */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Work package demand &amp; inbound supply controls</h2>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Work package</th>
                <th>Material</th>
                <th>Need date</th>
                <th className={styles.num}>Demand</th>
                <th className={styles.num}>Net issued</th>
                <th className={styles.num}>Reserved on hand</th>
                <th className={styles.num}>Confirmed inbound</th>
                <th className={styles.num}>Unconfirmed open</th>
                <th className={styles.num}>Timing gap</th>
                <th className={styles.num}>Proposed request</th>
                <th>Supply action</th>
              </tr>
            </thead>
            <tbody>
              {dataset.demands.length === 0 ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: 'center', padding: '24px', color: '#6b685d' }}>
                    No work package demand records yet. Create a location and receive stock first.
                  </td>
                </tr>
              ) : (
                dataset.demands.map((d) => {
                  const item = itemMap.get(d.item_id);
                  const unit = item?.issue_unit ?? 'unit';
                  const allocated = dataset.balances
                    .filter((b) => b.location_id === d.location_id && b.item_id === d.item_id)
                    .reduce((s, b) => s + b.reserved_qty, 0);

                  const ev = evaluateDemandAndSupply({
                    approvedDemandQty: d.approved_demand_qty,
                    netIssuedQty: d.net_issued_qty,
                    allocatedUsableOnHand: allocated,
                    confirmedInboundByNeedDate: d.confirmed_inbound_qty,
                    unconfirmedInboundOpenOrders: d.unconfirmed_inbound_qty,
                    openUnconvertedRequests: d.open_request_qty,
                  });

                  return (
                    <tr key={d.id}>
                      <td>
                        <strong>{d.project_code} · {d.work_code}</strong>
                        <div style={{ fontSize: '0.78rem', color: '#6b685d' }}>
                          {d.zone_name} {d.linked_po_ref ? `· ${d.linked_po_ref}` : ''}
                        </div>
                      </td>
                      <td>
                        <strong>{item?.material_code ?? ''}</strong> {item?.name ?? ''}
                        <div style={{ fontSize: '0.78rem', color: '#6b685d' }}>{d.required_lot_shade}</div>
                      </td>
                      <td>{formatShortDate(d.need_date)}</td>
                      <td className={styles.num}>{formatInvUnit(d.approved_demand_qty, unit)}</td>
                      <td className={styles.num}>{formatInvUnit(d.net_issued_qty, unit)}</td>
                      <td className={styles.num}>{formatInvUnit(allocated, unit)}</td>
                      <td className={styles.num}>{formatInvUnit(d.confirmed_inbound_qty, unit)}</td>
                      <td className={styles.num} style={{ fontWeight: d.unconfirmed_inbound_qty > 0 ? 800 : 400 }}>
                        {d.unconfirmed_inbound_qty}
                      </td>
                      <td
                        className={styles.num}
                        style={{
                          fontWeight: 800,
                          color: ev.timingGap > 0 ? '#b45309' : '#146c43',
                        }}
                      >
                        {ev.timingGap}
                      </td>
                      <td
                        className={styles.num}
                        style={{
                          fontWeight: 800,
                          color: ev.proposedNewRequest > 0 ? '#b42318' : '#111210',
                        }}
                      >
                        {ev.proposedNewRequest}
                      </td>
                      <td>
                        {d.unconfirmed_inbound_qty > 0 && canEdit ? (
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <form action={supAction}>
                              <input type="hidden" name="demand_id" value={d.id} />
                              <input type="hidden" name="supply_action" value="confirm_unconfirmed" />
                              <button
                                type="submit"
                                className={`${styles.btnPrimary} ${styles.btnSmall}`}
                                disabled={supPending}
                              >
                                Confirm on time
                              </button>
                            </form>
                            <form action={supAction}>
                              <input type="hidden" name="demand_id" value={d.id} />
                              <input type="hidden" name="supply_action" value="cancel_unconfirmed" />
                              <button
                                type="submit"
                                className={`${styles.btnOutline} ${styles.btnSmall}`}
                                disabled={supPending}
                              >
                                Cancel open {d.unconfirmed_inbound_qty}
                              </button>
                            </form>
                          </div>
                        ) : ev.proposedNewRequest > 0 ? (
                          <Link href="/procurement/requests" className={`${styles.btnPrimary} ${styles.btnSmall}`}>
                            Request {ev.proposedNewRequest} ›
                          </Link>
                        ) : (
                          <span style={{ fontSize: '0.82rem', color: '#146c43', fontWeight: 700 }}>
                            Covered
                          </span>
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

      {/* Allocate or Release Stock Lot Reservations */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Allocate or release lot reservations</h2>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Location &amp; Bin</th>
                <th>Material · Lot</th>
                <th className={styles.num}>Usable</th>
                <th className={styles.num}>Reserved</th>
                <th className={styles.num}>Free for other work</th>
                <th>Adjust reservation</th>
              </tr>
            </thead>
            <tbody>
              {dataset.balances.map((b) => {
                const loc = locMap.get(b.location_id);
                const item = itemMap.get(b.item_id);
                const unit = item?.issue_unit ?? 'unit';
                const free = Math.max(0, b.usable_qty - b.reserved_qty);
                return (
                  <tr key={b.id}>
                    <td>
                      <strong>{loc?.name ?? ''}</strong> · {b.bin_code}
                    </td>
                    <td>
                      <strong>{item?.material_code ?? ''}</strong> {item?.name ?? ''} · {b.lot_shade}
                    </td>
                    <td className={styles.num}>{formatInvUnit(b.usable_qty, unit)}</td>
                    <td className={styles.num}>{formatInvUnit(b.reserved_qty, unit)}</td>
                    <td className={styles.num}>{formatInvUnit(free, unit)}</td>
                    <td>
                      {canEdit && (
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {free > 0 && (
                            <form action={resvAction} style={{ display: 'inline-flex', gap: '4px' }}>
                              <input type="hidden" name="balance_id" value={b.id} />
                              <input type="hidden" name="mode" value="reserve" />
                              <input
                                type="number"
                                name="qty"
                                min="1"
                                max={free}
                                defaultValue={Math.min(1, free)}
                                className={styles.input}
                                style={{ width: '68px', padding: '4px 6px' }}
                              />
                              <button
                                type="submit"
                                className={`${styles.btnPrimary} ${styles.btnSmall}`}
                                disabled={resvPending}
                              >
                                Reserve
                              </button>
                            </form>
                          )}
                          {b.reserved_qty > 0 && (
                            <form action={resvAction} style={{ display: 'inline-flex', gap: '4px' }}>
                              <input type="hidden" name="balance_id" value={b.id} />
                              <input type="hidden" name="mode" value="release" />
                              <input
                                type="number"
                                name="qty"
                                min="1"
                                max={b.reserved_qty}
                                defaultValue={Math.min(1, b.reserved_qty)}
                                className={styles.input}
                                style={{ width: '68px', padding: '4px 6px' }}
                              />
                              <button
                                type="submit"
                                className={`${styles.btnOutline} ${styles.btnSmall}`}
                                disabled={resvPending}
                              >
                                Release
                              </button>
                            </form>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
