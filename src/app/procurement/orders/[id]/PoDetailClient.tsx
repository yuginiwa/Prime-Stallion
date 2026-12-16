'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useState } from 'react';
import { formatPhp, formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  computeOrderReconciliation,
  type ProcGoodsReceiptRow,
  type ProcInvoiceRow,
  type ProcOrderLineRow,
  type ProcOrderRow,
} from '@/domain/procurement';
import { pluralizePack } from '@/domain/quantities';
import {
  recordSupplierInvoiceAction,
  transitionPoStatusAction,
  type ProcActionResult,
} from '../../actions';
import styles from '@/app/estimates/estimates.module.css';

const initialResult: ProcActionResult = { ok: false, message: '' };

export function PoDetailClient({
  role,
  order,
  lines,
  receipts,
  invoices,
}: {
  role: UserRole;
  order: ProcOrderRow;
  lines: ProcOrderLineRow[];
  receipts: ProcGoodsReceiptRow[];
  invoices: ProcInvoiceRow[];
}) {
  const router = useRouter();
  const isAdmin = role === 'admin';
  const canEdit = role === 'admin' || role === 'encoder';
  const [showLogInv, setShowLogInv] = useState(false);
  const [invNo, setInvNo] = useState('');
  const [billedMap, setBilledMap] = useState<Record<string, string>>(() =>
    Object.fromEntries(lines.map((l) => [l.id, String(l.ordered_packs - l.cancelled_packs)])),
  );

  const [poState, poAction, poPending] = useActionState(transitionPoStatusAction, initialResult);
  const [invState, invAction, invPending] = useActionState(
    recordSupplierInvoiceAction,
    initialResult,
  );

  useEffect(() => {
    if (invState.ok && invState.invoiceId) {
      router.push(`/procurement/invoices/${invState.invoiceId}`);
    }
  }, [invState.ok, invState.invoiceId, router]);

  const approvedInvoices = invoices.filter((i) => i.status === 'approved');
  const recon = computeOrderReconciliation({
    orderLines: lines,
    freightCents: order.freight_cents,
    freightIncluded: order.freight_included,
    approvedBillsTotalCents: approvedInvoices.reduce((s, i) => s + i.billed_total_cents, 0),
    clearedPaymentsTotalCents: approvedInvoices.reduce((s, i) => s + i.paid_cents, 0),
  });

  const isApprovedOrIssued = ['approved', 'issued', 'acknowledged'].includes(order.status);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>
            {order.po_ref} / R0{order.revision_no} · {order.supplier_name}
          </h1>
          <p className={styles.pageSub}>
            {order.project_code} · {order.project_name} ({order.location_zone}) · Requested
            arrival:{' '}
            {order.requested_arrival ? formatShortDate(order.requested_arrival) : 'TBD'} · Status:{' '}
            <strong>{order.status.replace('_', ' ')}</strong> · Fulfillment:{' '}
            <strong>{order.fulfillment_status.replace('_', ' ')}</strong>
          </p>
        </div>

        <div className={styles.actions}>
          <a
            href={`/api/procurement/orders/${order.id}/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Print / A4 PO PDF
          </a>
          {isApprovedOrIssued && (
            <Link
              href={`/procurement/receiving?order=${order.id}`}
              className={styles.btnPrimary}
            >
              Receive on site ›
            </Link>
          )}
        </div>
      </div>

      {poState.message && (
        <div className={poState.ok ? styles.statusOk : styles.statusErr} role="status">
          {poState.message}
        </div>
      )}
      {invState.message && (
        <div className={invState.ok ? styles.statusOk : styles.statusErr} role="status">
          {invState.message}
        </div>
      )}

      {/* Reconciliation Strip (Prevent Double Counting — PR13 / PR19 / PR20) */}
      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Authorized PO total</span>
          <strong className={styles.kpiValue}>
            {formatPhp(recon.authorizedOrderTotalCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>
            {order.estimate_basis_cents > 0
              ? `Est. basis: ${formatPhp(order.estimate_basis_cents, { wholeOnly: true })}`
              : 'Approved order value'}
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Unbilled commitment</span>
          <strong className={styles.kpiValue}>
            {formatPhp(recon.unbilledCommitmentCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>
            Accepted goods: {formatPhp(recon.acceptedValueCents, { wholeOnly: true })}
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Approved unpaid bill</span>
          <strong className={styles.kpiValue}>
            {formatPhp(recon.approvedUnpaidBillCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>Transferred from commitment on bill approval</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Cleared payments</span>
          <strong className={styles.kpiValue}>
            {formatPhp(recon.clearedPaymentsCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>
            Reconciled total: {formatPhp(recon.reconciledTotalCents, { wholeOnly: true })}
          </span>
        </article>
      </section>

      {/* Admin Authority Controls */}
      {isAdmin && (
        <form action={poAction} className={styles.panel} style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <input type="hidden" name="order_id" value={order.id} />
          <input type="hidden" name="dispatch_channel" value="Email / PDF" />
          <strong style={{ marginRight: '8px' }}>Order Authority:</strong>
          {(order.status === 'draft' || order.status === 'awaiting_approval') && (
            <button
              type="submit"
              name="action_type"
              value="approve"
              className={styles.btnPrimary}
              disabled={poPending}
            >
              Approve PO &amp; Reserve Commitment
            </button>
          )}
          {order.status === 'approved' && (
            <button
              type="submit"
              name="action_type"
              value="issue"
              className={styles.btnPrimary}
              disabled={poPending}
            >
              Record PO Dispatched to Supplier
            </button>
          )}
          {order.status === 'issued' && (
            <button
              type="submit"
              name="action_type"
              value="acknowledge"
              className={styles.btnOutline}
              disabled={poPending}
            >
              Mark Supplier Acknowledged
            </button>
          )}
          {order.status !== 'cancelled' && order.status !== 'closed' && (
            <button
              type="submit"
              name="action_type"
              value="cancel_open"
              className={styles.btnOutline}
              disabled={poPending}
            >
              Cancel Open Unreceived Balance
            </button>
          )}
        </form>
      )}

      {/* PO Line Items */}
      <section className={styles.panel}>
        <h2>Order Lines ({lines.length})</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Item &amp; Specification</th>
                <th className={styles.num}>Ordered</th>
                <th className={styles.num}>Accepted</th>
                <th className={styles.num}>Rejected</th>
                <th className={styles.num}>Still Due</th>
                <th className={styles.num}>Unit Price</th>
                <th className={styles.num}>Line Total</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => {
                const stillDue = Math.max(
                  0,
                  l.ordered_packs - l.cancelled_packs - (l.accepted_packs - l.returned_packs),
                );
                return (
                  <tr key={l.id}>
                    <td>
                      <strong>
                        {l.material_code} · {l.material_name}
                      </strong>
                      {l.specification && <div className={styles.kpiHint}>{l.specification}</div>}
                    </td>
                    <td className={styles.num}>{pluralizePack(l.ordered_packs, l.pack_unit)}</td>
                    <td className={styles.num}>
                      <strong>{pluralizePack(l.accepted_packs, l.pack_unit)}</strong>
                    </td>
                    <td className={styles.num}>{l.rejected_packs}</td>
                    <td className={styles.num}>
                      <strong className={stillDue > 0 ? styles.warn : styles.positive}>
                        {pluralizePack(stillDue, l.pack_unit)}
                      </strong>
                    </td>
                    <td className={styles.num}>
                      {formatPhp(l.unit_price_cents, { wholeOnly: true })}
                    </td>
                    <td className={styles.num}>
                      <strong>{formatPhp(l.line_total_cents, { wholeOnly: true })}</strong>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Goods Receipts & Supplier Invoices */}
      <div className={styles.fieldGrid} style={{ alignItems: 'start' }}>
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Site Receipts ({receipts.length})</h2>
            {isApprovedOrIssued && (
              <Link
                href={`/procurement/receiving?order=${order.id}`}
                className={`${styles.btnOutline} ${styles.btnSmall}`}
              >
                + Record Receipt
              </Link>
            )}
          </div>
          {receipts.length === 0 ? (
            <p className={styles.kpiHint}>No deliveries received on site yet.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px' }}>
              {receipts.map((gr) => (
                <li key={gr.id}>
                  <strong>{gr.gr_ref}</strong> ({gr.received_date}) — DR {gr.supplier_dr_ref || 'N/A'}{' '}
                  · Accepted value: <strong>{formatPhp(gr.accepted_value_cents, { wholeOnly: true })}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={styles.panel} style={{ display: 'grid', gap: '10px' }}>
          <div className={styles.panelHead}>
            <h2>Supplier Invoices ({invoices.length})</h2>
            {canEdit && isApprovedOrIssued && (
              <button
                type="button"
                className={`${styles.btnPrimary} ${styles.btnSmall}`}
                onClick={() => setShowLogInv((v) => !v)}
              >
                {showLogInv ? 'Hide Form' : '+ Log Supplier Invoice'}
              </button>
            )}
          </div>

          {showLogInv && canEdit && (
            <form
              action={(fd) => {
                const payload = lines.map((l) => ({
                  orderLineId: l.id,
                  billedQty: Number.parseFloat(billedMap[l.id] || '0') || 0,
                }));
                fd.set('billed_lines_json', JSON.stringify(payload));
                invAction(fd);
              }}
              style={{ display: 'grid', gap: '10px', padding: '12px', background: '#f8f7f3', borderRadius: '8px' }}
            >
              <input type="hidden" name="order_id" value={order.id} />
              <label className={styles.field}>
                Supplier Invoice Number
                <input
                  name="supplier_invoice_no"
                  required
                  value={invNo}
                  onChange={(e) => setInvNo(e.target.value)}
                  placeholder="e.g. SI-2026-8812"
                />
              </label>
              {lines.map((l) => (
                <label key={l.id} className={styles.field}>
                  Billed Qty · {l.material_code} {l.material_name} (Accepted: {l.accepted_packs} / PO:{' '}
                  {l.ordered_packs} {l.pack_unit}s)
                  <input
                    inputMode="decimal"
                    value={billedMap[l.id] ?? ''}
                    onChange={(e) =>
                      setBilledMap((prev) => ({ ...prev, [l.id]: e.target.value }))
                    }
                  />
                </label>
              ))}
              <button type="submit" className={styles.btnPrimary} disabled={invPending}>
                {invPending ? 'Running Three-Way Match…' : 'Check Three-Way Match'}
              </button>
            </form>
          )}

          {invoices.length === 0 ? (
            <p className={styles.kpiHint}>No supplier invoices logged yet.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '8px' }}>
              {invoices.map((inv) => (
                <li key={inv.id}>
                  <Link
                    href={`/procurement/invoices/${inv.id}`}
                    style={{ fontWeight: 700, color: '#1d3b66' }}
                  >
                    {inv.invoice_ref} ({inv.supplier_invoice_no})
                  </Link>{' '}
                  — Billed {formatPhp(inv.billed_total_cents, { wholeOnly: true })} ·{' '}
                  <span
                    className={`${styles.badge} ${
                      inv.status === 'approved'
                        ? styles.badgeGreen
                        : inv.status === 'on_hold'
                          ? styles.badgeRed
                          : styles.badgeAmber
                    }`}
                  >
                    {inv.status.replace('_', ' ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
