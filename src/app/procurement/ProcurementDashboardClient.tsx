'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatPhp, formatShortDate, type UserRole } from '@/domain/cashflow';
import { computeOrderReconciliation } from '@/domain/procurement';
import type { ProcurementDataset } from '@/lib/procurement/dal';
import styles from '@/app/estimates/estimates.module.css';

export function ProcurementDashboardClient({
  role,
  dataset,
  initialProjectId = '',
}: {
  role: UserRole;
  dataset: ProcurementDataset;
  initialProjectId?: string;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState(initialProjectId);

  const openRequests = dataset.requests.filter(
    (r) =>
      (!projectFilter || r.cf_project_id === projectFilter) &&
      ['draft', 'submitted', 'returned', 'approved', 'partially_ordered'].includes(r.status),
  );
  const approvalOrders = dataset.orders.filter(
    (o) =>
      (!projectFilter || o.cf_project_id === projectFilter) && o.status === 'awaiting_approval',
  );
  const activeDeliveries = dataset.orders.filter(
    (o) =>
      (!projectFilter || o.cf_project_id === projectFilter) &&
      ['approved', 'issued', 'acknowledged'].includes(o.status) &&
      o.fulfillment_status !== 'complete' &&
      o.fulfillment_status !== 'short_closed',
  );
  const heldInvoices = dataset.invoices.filter((i) => i.status === 'on_hold');

  const visibleOrders = dataset.orders.filter((o) => {
    if (projectFilter && o.cf_project_id !== projectFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return [o.po_ref, o.supplier_name, o.project_name, o.project_code, o.work_code]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  // Compute exact non-double-counted unbilled commitments across active orders
  let totalUnbilledCommitmentCents = 0;
  let totalApprovedUnpaidCents = 0;
  for (const o of visibleOrders) {
    if (o.status === 'draft' || o.status === 'awaiting_approval' || o.status === 'cancelled') continue;
    const lines = dataset.orderLines.filter((l) => l.order_id === o.id);
    const invs = dataset.invoices.filter((i) => i.order_id === o.id && i.status === 'approved');
    const rec = computeOrderReconciliation({
      orderLines: lines,
      freightCents: o.freight_cents,
      freightIncluded: o.freight_included,
      approvedBillsTotalCents: invs.reduce((s, i) => s + i.billed_total_cents, 0),
      clearedPaymentsTotalCents: invs.reduce((s, i) => s + i.paid_cents, 0),
    });
    totalUnbilledCommitmentCents += rec.unbilledCommitmentCents;
    totalApprovedUnpaidCents += rec.approvedUnpaidBillCents;
  }

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Procurement Management</h1>
          <p className={styles.pageSub}>
            From verified BOM demand to comparable supplier offers, approved POs, mobile partial
            receiving, and three-way invoice matching. Each order is counted once with zero double
            counting in Cash Flow.
          </p>
        </div>
        <div className={styles.actions}>
          {canEdit && (
            <Link href="/procurement/requests" className={styles.btnPrimary}>
              + New request
            </Link>
          )}
          <Link href="/procurement/receiving" className={styles.btnOutline}>
            Receive materials
          </Link>
        </div>
      </div>

      {!dataset.schemaReady && (
        <div className={styles.statusWarn} role="status">
          <strong>Database migration required:</strong> Run{' '}
          <code>supabase/migrations/009_procurement_schema.sql</code> in Supabase SQL Editor to
          enable persistent Procurement requests, RFQs, POs, goods receipts, and invoice matching.
        </div>
      )}

      {/* Action Queue KPI Strip */}
      <section className={styles.kpiGrid}>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Site requests</span>
          <strong className={styles.kpiValue}>{openRequests.length}</strong>
          <span className={styles.kpiHint}>
            <Link href="/procurement/requests" style={{ color: 'inherit' }}>
              Review material requests ›
            </Link>
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Awaiting PO approval</span>
          <strong className={`${styles.kpiValue} ${approvalOrders.length > 0 ? styles.warn : ''}`}>
            {approvalOrders.length}
          </strong>
          <span className={styles.kpiHint}>Recommended offers pending Admin authority</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Deliveries due / partial</span>
          <strong className={styles.kpiValue}>{activeDeliveries.length}</strong>
          <span className={styles.kpiHint}>
            <Link href="/procurement/receiving" style={{ color: 'inherit' }}>
              Open mobile receiving ›
            </Link>
          </span>
        </article>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Invoice holds / exceptions</span>
          <strong className={styles.kpiValue}>{heldInvoices.length}</strong>
          <span className={styles.kpiHint}>
            Unbilled: {formatPhp(totalUnbilledCommitmentCents, { wholeOnly: true })} · Unpaid bills:{' '}
            {formatPhp(totalApprovedUnpaidCents, { wholeOnly: true })}
          </span>
        </article>
      </section>

      {/* Active RFQs / Offer Comparisons */}
      {dataset.rfqs.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Supplier Offer Comparisons (RFQs)</h2>
            <Link href="/procurement/requests" className={`${styles.btnOutline} ${styles.btnSmall}`}>
              All requests ›
            </Link>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>RFQ</th>
                  <th>Need Date</th>
                  <th>Offers Logged</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {dataset.rfqs.slice(0, 6).map((rfq) => {
                  const count = dataset.offers.filter((o) => o.rfq_id === rfq.id).length;
                  return (
                    <tr key={rfq.id}>
                      <td>
                        <strong>{rfq.rfq_ref}</strong>
                        <div className={styles.kpiHint}>{rfq.delivery_point}</div>
                      </td>
                      <td>{formatShortDate(rfq.need_date)} {rfq.need_date.slice(0, 4)}</td>
                      <td>{count} offer{count === 1 ? '' : 's'}</td>
                      <td>
                        <span className={`${styles.badge} ${rfq.status === 'awarded' ? styles.badgeGreen : styles.badgeAmber}`}>
                          {rfq.status}
                        </span>
                      </td>
                      <td>
                        <Link href={`/procurement/rfq/${rfq.id}`} className={`${styles.btnPrimary} ${styles.btnSmall}`}>
                          Compare offers ›
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Purchase Orders & Independent Fulfillment/Finance Status */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Purchase Orders ({visibleOrders.length})</h2>
          <div className={styles.actions}>
            <input
              type="search"
              className={styles.input}
              placeholder="Search PO, supplier, project…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              aria-label="Filter by project"
              className={styles.select}
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
            >
              <option value="">All projects</option>
              {dataset.cfProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>PO &amp; Project</th>
                <th>Supplier</th>
                <th>Promised Arrival</th>
                <th className={styles.num}>Delivered Total</th>
                <th>Order / Fulfillment / Finance</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '22px' }}>
                    No purchase orders yet.{' '}
                    <Link href="/procurement/requests" style={{ color: '#1d3b66', fontWeight: 700 }}>
                      Start the Silang Floor Finishes Pilot (PR-2026-0042 → Supplier B PO) ›
                    </Link>
                  </td>
                </tr>
              ) : (
                visibleOrders.map((po) => {
                  const poInv = dataset.invoices.find((i) => i.order_id === po.id);
                  return (
                    <tr key={po.id}>
                      <td>
                        <strong>
                          {po.po_ref} / R0{po.revision_no}
                        </strong>
                        <div className={styles.kpiHint}>
                          {po.project_code} · {po.project_name} · {po.work_code}
                        </div>
                      </td>
                      <td>
                        <strong>{po.supplier_name}</strong>
                        <div className={styles.kpiHint}>{po.supplier_quote_ref || '—'}</div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {po.requested_arrival ? formatShortDate(po.requested_arrival) : 'TBD'}
                      </td>
                      <td className={styles.num}>
                        <strong>{formatPhp(po.total_delivered_cents, { wholeOnly: true })}</strong>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                          <span className={`${styles.badge} ${po.status === 'approved' || po.status === 'issued' || po.status === 'acknowledged' ? styles.badgeGreen : styles.badgeAmber}`}>
                            {po.status.replace('_', ' ')}
                          </span>
                          <span className={`${styles.badge} ${po.fulfillment_status === 'complete' ? styles.badgeGreen : styles.badgeBlue}`}>
                            {po.fulfillment_status.replace('_', ' ')}
                          </span>
                          <span className={`${styles.badge} ${po.finance_status === 'cleared' ? styles.badgeGreen : styles.badgeGray}`}>
                            {po.finance_status.replace('_', ' ')}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className={styles.actions}>
                          <Link
                            href={`/procurement/orders/${po.id}`}
                            className={`${styles.btnPrimary} ${styles.btnSmall}`}
                          >
                            Open PO
                          </Link>
                          {poInv && (
                            <Link
                              href={`/procurement/invoices/${poInv.id}`}
                              className={`${styles.btnOutline} ${styles.btnSmall}`}
                            >
                              Invoice ({poInv.status.replace('_', ' ')})
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
