import Link from 'next/link';
import { formatShortDate } from '@/domain/cashflow';
import {
  evaluateProjectCloseout,
  formatInvUnit,
  isToolOverdue,
} from '@/domain/inventory';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getInventoryDataset } from '@/lib/inventory/dal';
import styles from '@/app/estimates/estimates.module.css';

export const dynamic = 'force-dynamic';

export default async function InventoryReportsPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/inventory/reports' }),
    getInventoryDataset(),
  ]);

  const todayIso = getManilaTodayIso();
  const canSeeCosts =
    session.profile.role === 'admin' || Boolean(session.profile.can_view_sensitive_docs);
  const itemMap = new Map(dataset.items.map((i) => [i.id, i]));
  const locMap = new Map(dataset.locations.map((l) => [l.id, l]));

  // Build Project Closeout Clearance summaries per distinct project_code (I20)
  const projectCodes = Array.from(
    new Set([
      ...dataset.locations.map((l) => l.project_code).filter((c) => c && c !== 'PS-OVERHEAD'),
      ...dataset.demands.map((d) => d.project_code).filter(Boolean),
    ]),
  );

  const closeoutRows = projectCodes.map((code) => {
    const projLocIds = new Set(
      dataset.locations.filter((l) => l.project_code === code).map((l) => l.id),
    );
    const projBalances = dataset.balances.filter(
      (b) => b.project_entitlement_code === code || projLocIds.has(b.location_id),
    );
    const projTransfers = dataset.transfers.filter(
      (t) =>
        (projLocIds.has(t.from_location_id) || projLocIds.has(t.to_location_id)) &&
        t.status !== 'reconciled',
    );
    const projTools = dataset.tools.filter(
      (t) => t.project_code === code && t.status !== 'available' && t.status !== 'retired',
    );

    return evaluateProjectCloseout({
      projectCode: code,
      openReservationsCount: projBalances.filter((b) => b.reserved_qty > 0).length,
      heldStockCount: projBalances.filter((b) => b.held_qty > 0).length,
      inTransitTransfersCount: projTransfers.length,
      unreturnedToolsCount: projTools.length,
      remainingUsableLotsCount: projBalances.filter((b) => b.usable_qty > 0).length,
    });
  });

  const overdueTools = dataset.tools.filter((t) => isToolOverdue(t, todayIso));

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Inventory reports, forms &amp; project closeout</h1>
          <p className={styles.pageSub}>
            Cutoff: {formatShortDate(todayIso)} (Asia/Manila) · Print official A4 field forms,
            download authorized CSV exports, and check project clearance status.
          </p>
        </div>
        <div className={styles.actions}>
          <Link href="/inventory" className={styles.btnOutline}>
            ‹ Back to stock
          </Link>
        </div>
      </div>

      {/* 4 Official Printable A4 Field Forms */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Official A4 printable field forms</h2>
        </div>
        <div className={styles.kpiGrid}>
          <article className={styles.panel} style={{ padding: '14px' }}>
            <span className={styles.kpiLabel}>INVENTORY / 01 MATERIALS</span>
            <strong style={{ fontSize: '1rem', display: 'block', margin: '4px 0 8px' }}>
              Material issue or return
            </strong>
            <a
              href="/api/inventory/forms/material-slip"
              target="_blank"
              rel="noopener noreferrer"
              className={`${styles.btnOutline} ${styles.btnSmall}`}
            >
              Open A4 Form ›
            </a>
          </article>

          <article className={styles.panel} style={{ padding: '14px' }}>
            <span className={styles.kpiLabel}>INVENTORY / 02 TRANSFERS</span>
            <strong style={{ fontSize: '1rem', display: 'block', margin: '4px 0 8px' }}>
              Site transfer manifest
            </strong>
            <a
              href="/api/inventory/forms/transfer-manifest"
              target="_blank"
              rel="noopener noreferrer"
              className={`${styles.btnOutline} ${styles.btnSmall}`}
            >
              Open A4 Form ›
            </a>
          </article>

          <article className={styles.panel} style={{ padding: '14px' }}>
            <span className={styles.kpiLabel}>INVENTORY / 03 STOCKTAKE</span>
            <strong style={{ fontSize: '1rem', display: 'block', margin: '4px 0 8px' }}>
              Blind physical count
            </strong>
            <a
              href="/api/inventory/forms/blind-count"
              target="_blank"
              rel="noopener noreferrer"
              className={`${styles.btnOutline} ${styles.btnSmall}`}
            >
              Open A4 Form ›
            </a>
          </article>

          <article className={styles.panel} style={{ padding: '14px' }}>
            <span className={styles.kpiLabel}>INVENTORY / 04 EQUIPMENT</span>
            <strong style={{ fontSize: '1rem', display: 'block', margin: '4px 0 8px' }}>
              Tool checkout and return
            </strong>
            <a
              href="/api/inventory/forms/tool-checkout"
              target="_blank"
              rel="noopener noreferrer"
              className={`${styles.btnOutline} ${styles.btnSmall}`}
            >
              Open A4 Form ›
            </a>
          </article>
        </div>
      </section>

      {/* Authorized CSV Exports */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Authorized CSV exports</h2>
        </div>
        <div className={styles.actions}>
          <a href="/api/inventory/export?kind=stock" className={styles.btnOutline}>
            Stock Balances CSV (Quantity Only)
          </a>
          <a href="/api/inventory/export?kind=movements" className={styles.btnOutline}>
            Movement Ledger CSV
          </a>
          <a href="/api/inventory/export?kind=tools" className={styles.btnOutline}>
            Tool Custody Register CSV
          </a>
          <a href="/api/inventory/export?kind=variances" className={styles.btnOutline}>
            Count Variances CSV
          </a>
          {canSeeCosts && (
            <a href="/api/inventory/export?kind=stock&costs=1" className={styles.btnPrimary}>
              Finance Valuation CSV (Restricted)
            </a>
          )}
        </div>
      </section>

      {/* Issued versus Expected Material Use */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Issued versus expected allowance</h2>
          <span style={{ fontSize: '0.82rem', color: '#5b5a52' }}>
            Verified installation progress remains independent in Project Management Site Diary
          </span>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Project · Work Package</th>
                <th>Material</th>
                <th className={styles.num}>Approved demand</th>
                <th className={styles.num}>Net issued to crew</th>
                <th className={styles.num}>Remaining need</th>
              </tr>
            </thead>
            <tbody>
              {dataset.demands.map((d) => {
                const it = itemMap.get(d.item_id);
                const unit = it?.issue_unit ?? 'unit';
                const rem = Math.max(0, d.approved_demand_qty - d.net_issued_qty);
                return (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.project_code} · {d.work_code}</strong> ({d.zone_name})
                    </td>
                    <td>{it ? `${it.material_code} ${it.name}` : ''}</td>
                    <td className={styles.num}>{formatInvUnit(d.approved_demand_qty, unit)}</td>
                    <td className={styles.num}><strong>{formatInvUnit(d.net_issued_qty, unit)}</strong></td>
                    <td className={styles.num}>{formatInvUnit(rem, unit)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Project Closeout Clearance (I20) */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Project closeout clearance (I20)</h2>
          <span style={{ fontSize: '0.82rem', color: '#5b5a52' }}>
            Closing a project never erases inventory or triggers automatic cash/progress entries
          </span>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Project</th>
                <th>Clearance status</th>
                <th>Open items to reconcile before release</th>
              </tr>
            </thead>
            <tbody>
              {closeoutRows.length === 0 ? (
                <tr>
                  <td colSpan={3} style={{ textAlign: 'center', color: '#6b685d', padding: '18px' }}>
                    No active project stock records found.
                  </td>
                </tr>
              ) : (
                closeoutRows.map((c) => (
                  <tr key={c.projectCode}>
                    <td><strong>{c.projectCode}</strong></td>
                    <td style={{ fontWeight: 800, color: c.readyForClearance ? '#146c43' : '#b45309' }}>
                      {c.readyForClearance ? 'Ready for clearance' : 'Open items remaining'}
                    </td>
                    <td>
                      {c.readyForClearance
                        ? 'All stock, reservations, transfers, and tools cleared.'
                        : c.blockers.join(' · ')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Overdue Tools Watchlist */}
      {overdueTools.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Overdue tools watchlist ({overdueTools.length})</h2>
            <Link href="/inventory/tools" className={`${styles.btnOutline} ${styles.btnSmall}`}>
              Open tool register ›
            </Link>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Custodian</th>
                  <th>Project / Location</th>
                  <th>Due date</th>
                </tr>
              </thead>
              <tbody>
                {overdueTools.map((t) => {
                  const loc = t.current_location_id ? locMap.get(t.current_location_id) : null;
                  return (
                    <tr key={t.id}>
                      <td><strong>{t.asset_tag} · {t.name}</strong></td>
                      <td>{t.current_holder}</td>
                      <td>{t.project_code} · {loc?.name ?? ''}</td>
                      <td style={{ color: '#b42318', fontWeight: 800 }}>
                        {t.due_back_at ? formatShortDate(t.due_back_at) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
