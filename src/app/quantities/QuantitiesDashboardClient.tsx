'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatPhp, type UserRole } from '@/domain/cashflow';
import {
  QTY_PURPOSE_LABELS,
  QTY_STATUS_LABELS,
  formatRevCode,
  type QtyRevisionStatus,
} from '@/domain/quantities';
import type { QuantitiesDashboardDataset } from '@/lib/quantities/dal';
import styles from '@/app/estimates/estimates.module.css';

export function QuantitiesDashboardClient({
  role,
  dataset,
  initialProjectFilter = '',
}: {
  role: UserRole;
  dataset: QuantitiesDashboardDataset;
  initialProjectFilter?: string;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [projectFilter, setProjectFilter] = useState<string>(initialProjectFilter);

  const filtered = dataset.items.filter((item) => {
    if (projectFilter && item.set.cf_project_id !== projectFilter) return false;
    if (statusFilter !== 'all' && item.set.latest_status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = [
        item.set.ref_no,
        item.set.title,
        item.set.project_name,
        item.set.project_code,
        item.set.location_zone,
        item.set.lead_ref,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const inReviewCount = dataset.items.filter((i) => i.set.latest_status === 'in_review').length;
  const unverifiedTotal = dataset.items.reduce((s, i) => s + i.unverifiedCount, 0);
  const priceAlertsTotal = dataset.items.reduce((s, i) => s + i.priceAlertCount, 0);
  const timingGapsTotal = dataset.items.reduce((s, i) => s + i.timingGapCount, 0);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>BOQ &amp; BOM Generator</h1>
          <p className={styles.pageSub}>
            One checked set of room &amp; drawing measurements produces the Client BOQ, Internal
            Cost BOQ, Consolidated BOM, and Supply-Netted Purchase Request. Never combine selling
            price, internal cost, and purchasing spend into one total.
          </p>
        </div>
        <div className={styles.actions}>
          <Link href="/quantities/library" className={styles.btnOutline}>
            Rate &amp; Material Library
          </Link>
          {canEdit && (
            <Link href="/quantities/new" className={styles.btnPrimary}>
              + New takeoff
            </Link>
          )}
        </div>
      </div>

      {!dataset.schemaReady && (
        <div className={styles.statusWarn} role="status">
          <strong>Database migration required:</strong> Run{' '}
          <code>supabase/migrations/007_boq_bom_schema.sql</code> in Supabase SQL Editor to enable
          persistent BOQ &amp; BOM packages, revisions, and material requests.
        </div>
      )}

      {/* Alerts KPI Strip (never summing unrelated alternative scenarios!) */}
      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Quantity packages</span>
          <strong className={styles.kpiValue}>{dataset.items.length}</strong>
          <span className={styles.kpiHint}>Values shown per package &amp; revision only</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Awaiting approval</span>
          <strong className={`${styles.kpiValue} ${inReviewCount > 0 ? styles.warn : ''}`}>
            {inReviewCount}
          </strong>
          <span className={styles.kpiHint}>Submitted for engineering / commercial review</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Unverified / rate alerts</span>
          <strong
            className={`${styles.kpiValue} ${unverifiedTotal + priceAlertsTotal > 0 ? styles.warn : ''}`}
          >
            {unverifiedTotal + priceAlertsTotal}
          </strong>
          <span className={styles.kpiHint}>
            {unverifiedTotal} unverified measurements · {priceAlertsTotal} missing/expired rates
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Delivery timing gaps</span>
          <strong className={`${styles.kpiValue} ${timingGapsTotal > 0 ? styles.negative : ''}`}>
            {timingGapsTotal}
          </strong>
          <span className={styles.kpiHint}>Confirmed orders arriving past site need date</span>
        </article>
      </section>

      {/* Search & Filters */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Takeoffs, BOQ &amp; BOM Packages</h2>
          <div className={styles.actions}>
            <input
              type="search"
              className={styles.input}
              placeholder="Search project, code, zone…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              aria-label="Filter by project"
              className={styles.select}
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
            >
              <option value="">All projects &amp; leads</option>
              {dataset.cfProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by status"
              className={styles.select}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              {(Object.keys(QTY_STATUS_LABELS) as QtyRevisionStatus[]).map((st) => (
                <option key={st} value={st}>
                  {QTY_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Package &amp; Revision</th>
                <th>Purpose &amp; Status</th>
                <th className={styles.num}>Direct Cost</th>
                <th className={styles.num}>Client Selling</th>
                <th className={styles.num}>New Purchase Need</th>
                <th>Alerts</th>
                <th>Open</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '24px' }}>
                    {dataset.items.length === 0 ? (
                      <>
                        No BOQ &amp; BOM packages yet.{' '}
                        <Link href="/quantities/new" style={{ color: '#1d3b66', fontWeight: 700 }}>
                          Start the Silang Residence Floor Finishes Pilot ›
                        </Link>
                      </>
                    ) : (
                      'No packages match the current filters.'
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.set.id}>
                    <td>
                      <strong>{item.set.title}</strong>
                      <div className={styles.kpiHint}>
                        {item.set.ref_no} / {formatRevCode(item.set.current_rev_no)} ·{' '}
                        {item.set.project_name} ({item.set.project_code}) · {item.set.location_zone}
                      </div>
                    </td>
                    <td>
                      <div>{QTY_PURPOSE_LABELS[item.set.purpose]}</div>
                      <span
                        className={`${styles.badge} ${
                          item.set.latest_status === 'released' ||
                          item.set.latest_status === 'approved'
                            ? styles.badgeGreen
                            : item.set.latest_status === 'in_review'
                              ? styles.badgeAmber
                              : styles.badgeGray
                        }`}
                      >
                        {QTY_STATUS_LABELS[item.set.latest_status]}
                      </span>
                      {item.set.is_pre_contract && (
                        <span
                          className={`${styles.badge} ${styles.badgeBlue}`}
                          style={{ marginLeft: '4px' }}
                        >
                          Pre-contract
                        </span>
                      )}
                    </td>
                    <td className={styles.num}>
                      <strong>
                        {formatPhp(item.evaluation.totalDirectCostCents, { wholeOnly: true })}
                      </strong>
                      <div className={styles.kpiHint}>Internal cost</div>
                    </td>
                    <td className={styles.num}>
                      <strong>
                        {formatPhp(item.evaluation.totalSellingAmountCents, { wholeOnly: true })}
                      </strong>
                      <div className={styles.kpiHint}>Client BOQ</div>
                    </td>
                    <td className={styles.num}>
                      <strong>
                        {formatPhp(item.netting.newPurchaseNeedCents, { wholeOnly: true })}
                      </strong>
                      <div className={styles.kpiHint}>Uncovered spend</div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                        {item.unverifiedCount > 0 && (
                          <span className={`${styles.badge} ${styles.badgeAmber}`}>
                            {item.unverifiedCount} unverified
                          </span>
                        )}
                        {item.priceAlertCount > 0 && (
                          <span className={`${styles.badge} ${styles.badgeRed}`}>
                            {item.priceAlertCount} rate alert
                          </span>
                        )}
                        {item.timingGapCount > 0 && (
                          <span className={`${styles.badge} ${styles.badgeRed}`}>
                            {item.timingGapCount} timing gap
                          </span>
                        )}
                        {item.unverifiedCount === 0 &&
                          item.priceAlertCount === 0 &&
                          item.timingGapCount === 0 && (
                            <span className={`${styles.badge} ${styles.badgeGreen}`}>Clean</span>
                          )}
                      </div>
                    </td>
                    <td>
                      <div className={styles.actions}>
                        <Link
                          href={`/quantities/${item.set.id}/takeoff`}
                          className={`${styles.btnPrimary} ${styles.btnSmall}`}
                        >
                          Takeoff
                        </Link>
                        <Link
                          href={`/quantities/${item.set.id}/requests`}
                          className={`${styles.btnOutline} ${styles.btnSmall}`}
                        >
                          Requests
                        </Link>
                      </div>
                    </td>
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
