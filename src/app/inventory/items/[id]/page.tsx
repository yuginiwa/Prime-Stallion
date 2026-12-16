import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatPhp, formatShortDate } from '@/domain/cashflow';
import {
  MOVEMENT_TYPE_LABELS,
  OWNERSHIP_LABELS,
  formatInvUnit,
} from '@/domain/inventory';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getInventoryDataset } from '@/lib/inventory/dal';
import styles from '@/app/estimates/estimates.module.css';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export default async function InventoryItemCardPage({ params }: Props) {
  const [{ id }, session, dataset] = await Promise.all([
    params,
    requireCashflowSession({ nextPath: '/inventory' }),
    getInventoryDataset(),
  ]);

  const item = dataset.items.find((i) => i.id === id || i.material_code.toLowerCase() === id.toLowerCase());
  if (!item) notFound();

  const canSeeCosts =
    session.profile.role === 'admin' || Boolean(session.profile.can_view_sensitive_docs);

  const locMap = new Map(dataset.locations.map((l) => [l.id, l]));
  const itemBalances = dataset.balances.filter((b) => b.item_id === item.id);
  const itemMovements = dataset.movements.filter((m) => m.item_id === item.id);
  const itemDemands = dataset.demands.filter((d) => d.item_id === item.id);

  const totalUsable = itemBalances.reduce((s, b) => s + b.usable_qty, 0);
  const totalReserved = itemBalances.reduce((s, b) => s + b.reserved_qty, 0);
  const totalHeld = itemBalances.reduce((s, b) => s + b.held_qty, 0);
  const totalInTransit = itemBalances.reduce((s, b) => s + b.in_transit_qty, 0);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link href="/inventory" style={{ fontSize: '0.84rem', color: '#5b5a52' }}>
            ‹ Back to site inventory
          </Link>
          <h1 style={{ marginTop: '6px' }}>
            {item.material_code} · {item.name}
          </h1>
          <p className={styles.pageSub}>
            {item.specification || 'Standard catalog specification'} · Issue unit:{' '}
            <strong>{item.issue_unit}</strong> · Pack factor:{' '}
            <strong>
              {item.pack_factor} {item.base_unit}/{item.purchase_unit}
            </strong>{' '}
            {item.conversion_verified ? '(Verified)' : '(Unverified — issue blocked)'}
          </p>
        </div>

        <div className={styles.actions}>
          <Link href="/inventory/movements/new" className={styles.btnPrimary}>
            Issue or return ›
          </Link>
          <a
            href="/api/inventory/forms/material-slip"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Print blank slip
          </a>
        </div>
      </div>

      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Usable across all sites</span>
          <strong className={styles.kpiValue}>{formatInvUnit(totalUsable, item.issue_unit)}</strong>
          <span className={styles.kpiHint}>
            Free unreserved: {formatInvUnit(Math.max(0, totalUsable - totalReserved), item.issue_unit)}
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Reserved to tasks</span>
          <strong className={styles.kpiValue}>{formatInvUnit(totalReserved, item.issue_unit)}</strong>
          <span className={styles.kpiHint}>{itemDemands.length} linked work package(s)</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>In transit</span>
          <strong className={styles.kpiValue}>{formatInvUnit(totalInTransit, item.issue_unit)}</strong>
          <span className={styles.kpiHint}>Excluded from site usable stock</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Held / damaged</span>
          <strong className={`${styles.kpiValue} ${totalHeld > 0 ? styles.negative : ''}`}>
            {formatInvUnit(totalHeld, item.issue_unit)}
          </strong>
          <span className={styles.kpiHint}>Awaiting review or disposal</span>
        </article>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Balances by location, bin &amp; lot</h2>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Location</th>
                <th>Bin</th>
                <th>Lot / Shade</th>
                <th>Ownership</th>
                <th className={styles.num}>Usable</th>
                <th className={styles.num}>Reserved</th>
                <th className={styles.num}>Free</th>
                <th className={styles.num}>Held</th>
                <th className={styles.num}>In transit</th>
                {canSeeCosts && <th className={styles.num}>Unit cost</th>}
              </tr>
            </thead>
            <tbody>
              {itemBalances.map((b) => {
                const loc = locMap.get(b.location_id);
                return (
                  <tr key={b.id}>
                    <td>
                      <strong>{loc?.name ?? b.location_id}</strong>
                      <div style={{ fontSize: '0.78rem', color: '#6b685d' }}>
                        {b.project_entitlement_code || loc?.project_code}
                      </div>
                    </td>
                    <td>{b.bin_code}</td>
                    <td><strong>{b.lot_shade}</strong></td>
                    <td>{OWNERSHIP_LABELS[b.ownership_type]}</td>
                    <td className={styles.num}>{formatInvUnit(b.usable_qty, item.issue_unit)}</td>
                    <td className={styles.num}>{formatInvUnit(b.reserved_qty, item.issue_unit)}</td>
                    <td className={styles.num}>
                      {formatInvUnit(Math.max(0, b.usable_qty - b.reserved_qty), item.issue_unit)}
                    </td>
                    <td className={styles.num}>{b.held_qty}</td>
                    <td className={styles.num}>{b.in_transit_qty}</td>
                    {canSeeCosts && (
                      <td className={styles.num}>
                        {b.avg_unit_cost_cents > 0 ? formatPhp(b.avg_unit_cost_cents) : '—'}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Immutable stock movement history ({itemMovements.length})</h2>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Reference</th>
                <th>Date</th>
                <th>Movement</th>
                <th>Location / Bin</th>
                <th>Lot</th>
                <th className={styles.num}>Usable Δ</th>
                <th className={styles.num}>Issued Δ</th>
                <th>Recipient / Reason</th>
                <th>Form</th>
              </tr>
            </thead>
            <tbody>
              {itemMovements.map((m) => {
                const loc = locMap.get(m.location_id);
                return (
                  <tr key={m.id}>
                    <td><strong>{m.movement_ref}</strong></td>
                    <td>{formatShortDate(m.effective_date)}</td>
                    <td>{MOVEMENT_TYPE_LABELS[m.movement_type]}</td>
                    <td>{loc?.name ?? ''} · {m.bin_code}</td>
                    <td>{m.lot_shade}</td>
                    <td className={styles.num}>
                      {m.qty_delta_usable > 0 ? `+${m.qty_delta_usable}` : m.qty_delta_usable}
                    </td>
                    <td className={styles.num}>
                      {m.qty_delta_issued > 0 ? `+${m.qty_delta_issued}` : m.qty_delta_issued}
                    </td>
                    <td>
                      {m.recipient_name ? <strong>{m.recipient_name}</strong> : null}{' '}
                      {m.reason || m.condition_note}
                    </td>
                    <td>
                      <a
                        href={`/api/inventory/forms/material-slip?id=${m.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`${styles.btnOutline} ${styles.btnSmall}`}
                      >
                        Slip A4
                      </a>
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
