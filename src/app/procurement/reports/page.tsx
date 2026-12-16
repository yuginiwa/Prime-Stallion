import Link from 'next/link';
import { formatPhp, formatShortDate } from '@/domain/cashflow';
import { computeOrderReconciliation } from '@/domain/procurement';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getProcurementDataset } from '@/lib/procurement/dal';
import styles from '@/app/estimates/estimates.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Procurement Reports' };

export default async function ProcurementReportsPage() {
  const [, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/procurement/reports' }),
    getProcurementDataset('/procurement/reports'),
  ]);

  const heldInvoices = dataset.invoices.filter((i) => i.status === 'on_hold');
  const openOrders = dataset.orders.filter(
    (o) => !['cancelled', 'closed'].includes(o.status),
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Procurement Reports &amp; Open Balances</h1>
          <p className={styles.pageSub}>
            As of {formatShortDate(dataset.todayIso)} {dataset.todayIso.slice(0, 4)} · Open orders
            by promised arrival, price variance vs estimate, unbilled receipts, and invoices on
            hold.
          </p>
        </div>
      </div>

      <section className={styles.panel}>
        <h2>Open Orders &amp; Cost Reconciliation ({openOrders.length})</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>PO &amp; Supplier</th>
                <th>Promised Arrival</th>
                <th className={styles.num}>Authorized PO</th>
                <th className={styles.num}>Variance vs Est.</th>
                <th className={styles.num}>Unbilled Comm.</th>
                <th className={styles.num}>Approved Unpaid</th>
                <th>Closure State</th>
              </tr>
            </thead>
            <tbody>
              {openOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '20px' }}>
                    No active purchase orders.
                  </td>
                </tr>
              ) : (
                openOrders.map((po) => {
                  const lines = dataset.orderLines.filter((l) => l.order_id === po.id);
                  const appInvs = dataset.invoices.filter(
                    (i) => i.order_id === po.id && i.status === 'approved',
                  );
                  const rec = computeOrderReconciliation({
                    orderLines: lines,
                    freightCents: po.freight_cents,
                    freightIncluded: po.freight_included,
                    approvedBillsTotalCents: appInvs.reduce((s, i) => s + i.billed_total_cents, 0),
                    clearedPaymentsTotalCents: appInvs.reduce((s, i) => s + i.paid_cents, 0),
                  });
                  const variance = po.total_delivered_cents - po.estimate_basis_cents;
                  return (
                    <tr key={po.id}>
                      <td>
                        <Link
                          href={`/procurement/orders/${po.id}`}
                          style={{ fontWeight: 700, color: '#1d3b66' }}
                        >
                          {po.po_ref}
                        </Link>
                        <div className={styles.kpiHint}>
                          {po.supplier_name} · {po.project_code}
                        </div>
                      </td>
                      <td>{po.requested_arrival || 'TBD'}</td>
                      <td className={styles.num}>
                        <strong>
                          {formatPhp(rec.authorizedOrderTotalCents, { wholeOnly: true })}
                        </strong>
                      </td>
                      <td className={styles.num}>
                        {po.estimate_basis_cents > 0 ? (
                          <span className={variance > 0 ? styles.warn : styles.positive}>
                            {variance >= 0 ? '+' : ''}
                            {formatPhp(variance, { wholeOnly: true })}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className={styles.num}>
                        {formatPhp(rec.unbilledCommitmentCents, { wholeOnly: true })}
                      </td>
                      <td className={styles.num}>
                        {formatPhp(rec.approvedUnpaidBillCents, { wholeOnly: true })}
                      </td>
                      <td>
                        <span className={`${styles.badge} ${rec.fulfillmentCanClose ? styles.badgeGreen : styles.badgeAmber}`}>
                          {rec.fulfillmentCanClose ? 'Fulfillment done' : 'Open delivery'}
                        </span>{' '}
                        <span className={`${styles.badge} ${rec.financeCanClose ? styles.badgeGreen : styles.badgeBlue}`}>
                          {rec.financeCanClose ? 'Finance settled' : 'Finance open'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.panel}>
        <h2>Invoices On Hold ({heldInvoices.length})</h2>
        {heldInvoices.length === 0 ? (
          <p className={styles.kpiHint}>No supplier invoices currently on hold.</p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '8px' }}>
            {heldInvoices.map((inv) => (
              <li key={inv.id}>
                <Link
                  href={`/procurement/invoices/${inv.id}`}
                  style={{ fontWeight: 700, color: '#b42318' }}
                >
                  {inv.invoice_ref} ({inv.supplier_invoice_no}) — {inv.supplier_name}
                </Link>{' '}
                · Unmatched: <strong>{formatPhp(inv.unmatched_cents, { wholeOnly: true })}</strong>{' '}
                — {inv.hold_reason}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
