'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useState } from 'react';
import { formatPhp, type UserRole } from '@/domain/cashflow';
import type {
  ProcGoodsReceiptRow,
  ProcInvoiceRow,
  ProcOrderLineRow,
  ProcOrderRow,
} from '@/domain/procurement';
import { pluralizePack } from '@/domain/quantities';
import {
  approveInvoiceToFinanceAction,
  recordSupplierInvoiceAction,
  type ProcActionResult,
} from '../../actions';
import styles from '@/app/estimates/estimates.module.css';
import qStyles from '@/app/quantities/quantities.module.css';
import pStyles from '../../procurement.module.css';

const initialResult: ProcActionResult = { ok: false, message: '' };

export function InvoiceReviewClient({
  role,
  invoice,
  order,
  orderLines,
  latestReceipt,
}: {
  role: UserRole;
  invoice: ProcInvoiceRow;
  order: ProcOrderRow;
  orderLines: ProcOrderLineRow[];
  latestReceipt: ProcGoodsReceiptRow | null;
}) {
  const router = useRouter();
  const isAdmin = role === 'admin';
  const canEdit = role === 'admin' || role === 'encoder';
  const [showCorrectForm, setShowCorrectForm] = useState(false);
  const [corrNo, setCorrNo] = useState(`${invoice.supplier_invoice_no}-CORR`);

  const [appState, appAction, appPending] = useActionState(
    approveInvoiceToFinanceAction,
    initialResult,
  );
  const [corrState, corrAction, corrPending] = useActionState(
    recordSupplierInvoiceAction,
    initialResult,
  );

  useEffect(() => {
    if (corrState.ok && corrState.invoiceId) {
      router.push(`/procurement/invoices/${corrState.invoiceId}`);
    }
  }, [corrState.ok, corrState.invoiceId, router]);

  const isHeld = invoice.status === 'on_hold' || invoice.unmatched_cents > 0 || invoice.duplicate_flagged;

  return (
    <>
      {/* Concept 04 Header */}
      <div className={styles.pageHead}>
        <div>
          <h1>Invoice review</h1>
          <p className={styles.pageSub}>
            {order.po_ref} / {order.supplier_name} • {latestReceipt?.gr_ref || 'No GR'} /{' '}
            {order.project_name} · Invoice {invoice.supplier_invoice_no}
          </p>
        </div>
        <div className={styles.actions}>
          <Link href={`/procurement/orders/${order.id}`} className={styles.btnOutline}>
            View PO &amp; evidence
          </Link>
          {isHeld && canEdit && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => setShowCorrectForm((v) => !v)}
            >
              {showCorrectForm ? 'Hide Correction Form' : 'Request / Log Correction'}
            </button>
          )}
          {!isHeld && isAdmin && invoice.status !== 'approved' && (
            <form action={appAction}>
              <input type="hidden" name="invoice_id" value={invoice.id} />
              <button type="submit" className={styles.btnPrimary} disabled={appPending}>
                {appPending ? 'Approving…' : 'Approve & Send Payable to Cash Flow'}
              </button>
            </form>
          )}
        </div>
      </div>

      {appState.message && (
        <div className={appState.ok ? styles.statusOk : styles.statusErr} role="status">
          {appState.message}
        </div>
      )}
      {corrState.message && (
        <div className={corrState.ok ? styles.statusOk : styles.statusErr} role="status">
          {corrState.message}
        </div>
      )}

      {/* Concept 04 4 KPI Cards */}
      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Purchase order</span>
          <strong className={styles.kpiValue}>
            {formatPhp(order.total_delivered_cents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>Approved order amount</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Accepted goods</span>
          <strong className={styles.kpiValue}>
            {formatPhp(invoice.accepted_ceiling_cents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>Verified accepted site ceiling</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Supplier invoice</span>
          <strong className={styles.kpiValue}>
            {formatPhp(invoice.billed_total_cents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>
            {invoice.advance_applied_cents > 0
              ? `Advance applied: ${formatPhp(invoice.advance_applied_cents, { wholeOnly: true })}`
              : `Net payable: ${formatPhp(invoice.net_payable_cents, { wholeOnly: true })}`}
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Unmatched</span>
          <strong
            className={`${styles.kpiValue} ${invoice.unmatched_cents > 0 ? styles.negative : styles.positive}`}
          >
            {formatPhp(invoice.unmatched_cents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>
            {invoice.unmatched_cents > 0 ? 'Billed ahead of accepted delivery' : 'Clean match'}
          </span>
        </article>
      </section>

      {/* Concept 04 Three-Way Match Table */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Three-way match</h2>
          <span
            className={`${styles.badge} ${
              invoice.status === 'approved'
                ? styles.badgeGreen
                : isHeld
                  ? styles.badgeRed
                  : styles.badgeAmber
            }`}
          >
            {invoice.status === 'approved'
              ? 'Approved for Finance'
              : isHeld
                ? 'Payment on hold'
                : 'Ready for Admin approval'}
          </span>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Item</th>
                <th className={styles.num}>PO qty</th>
                <th className={styles.num}>Accepted</th>
                <th className={styles.num}>Billed</th>
                <th className={styles.num}>Match value</th>
                <th className={styles.num}>Difference</th>
              </tr>
            </thead>
            <tbody>
              {invoice.line_matches.map((lm) => (
                <tr key={lm.order_line_id}>
                  <td>
                    <strong>{lm.material_name}</strong>
                    <div className={styles.kpiHint}>{lm.material_code}</div>
                  </td>
                  <td className={styles.num}>{pluralizePack(lm.po_qty, lm.pack_unit)}</td>
                  <td className={styles.num}>{pluralizePack(lm.accepted_qty, lm.pack_unit)}</td>
                  <td className={styles.num}>{pluralizePack(lm.billed_qty, lm.pack_unit)}</td>
                  <td className={styles.num}>
                    {formatPhp(lm.match_value_cents, { wholeOnly: true })}
                  </td>
                  <td className={styles.num}>
                    <strong className={lm.difference_cents > 0 ? styles.negative : undefined}>
                      {formatPhp(lm.difference_cents, { wholeOnly: true })}
                    </strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Concept 04 Soft Red Hold Banner */}
      {isHeld && (
        <div className={pStyles.holdBanner} role="status">
          <h3>Resolve the unmatched difference before releasing the invoice</h3>
          <p>{invoice.hold_reason}</p>
          <p>
            Ask for a corrected invoice matching accepted quantities or wait for the remaining goods
            to be received and accepted. No payment has been posted.
          </p>
        </div>
      )}

      {/* Quick Log Corrected Invoice (prefilled with exact accepted quantities — PR13!) */}
      {showCorrectForm && canEdit && (
        <form
          action={(fd) => {
            const payload = orderLines.map((l) => ({
              orderLineId: l.id,
              billedQty: Math.max(0, l.accepted_packs - l.returned_packs - l.invoiced_packs),
            }));
            fd.set('billed_lines_json', JSON.stringify(payload));
            corrAction(fd);
          }}
          className={styles.panel}
          style={{ display: 'grid', gap: '12px' }}
        >
          <input type="hidden" name="order_id" value={order.id} />
          <input type="hidden" name="replaces_invoice_id" value={invoice.id} />
          <h2>Log Corrected Supplier Invoice (Matches Accepted Goods Ceiling)</h2>
          <p className={styles.kpiHint}>
            Replaces disputed invoice <strong>{invoice.supplier_invoice_no}</strong> while keeping
            the original invoice and its resolution in audit history.
          </p>
          <label className={styles.field}>
            Corrected Supplier Invoice Number
            <input
              name="supplier_invoice_no"
              required
              value={corrNo}
              onChange={(e) => setCorrNo(e.target.value)}
            />
          </label>
          <div className={styles.actions}>
            <button type="submit" className={styles.btnPrimary} disabled={corrPending}>
              {corrPending ? 'Matching…' : 'Submit Corrected Invoice for Approval'}
            </button>
          </div>
        </form>
      )}

      <div className={qStyles.designNote}>
        <span>
          <strong>AUDIT RULE:</strong> A corrected invoice replaces the disputed amount. Keep the
          first invoice and its resolution in the audit history.
        </span>
        <span>{invoice.invoice_ref}</span>
      </div>
    </>
  );
}
