'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  evaluateDemandAndSupply,
  formatInvUnit,
  isToolOverdue,
} from '@/domain/inventory';
import type { InventoryDataset } from '@/lib/inventory/dal';
import { seedSilangInventoryPilotAction } from './actions';
import styles from '@/app/estimates/estimates.module.css';
import inv from './inventory.module.css';

export function InventoryDashboardClient({
  role,
  dataset,
  todayIso,
  initialLocationId = '',
}: {
  role: UserRole;
  dataset: InventoryDataset;
  todayIso: string;
  initialLocationId?: string;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const defaultLoc =
    initialLocationId ||
    dataset.locations.find((l) => l.code === 'ST-SILANG')?.id ||
    dataset.locations[0]?.id ||
    '';

  const [locationId, setLocationId] = useState(defaultLoc);
  const [search, setSearch] = useState('');
  const [pilotMsg, setPilotMsg] = useState('');
  const [pilotErr, setPilotErr] = useState('');
  const [pending, startTransition] = useTransition();

  const selectedLocation = dataset.locations.find((l) => l.id === locationId) ?? null;
  const itemMap = new Map(dataset.items.map((i) => [i.id, i]));

  const locBalances = dataset.balances.filter((b) =>
    locationId ? b.location_id === locationId : true,
  );
  const locDemands = dataset.demands.filter((d) =>
    locationId ? d.location_id === locationId : true,
  );
  const locMovements = dataset.movements.filter((m) =>
    locationId ? m.location_id === locationId : true,
  );

  // Build per-material table rows (never summing incompatible units across items!)
  const materialRows = dataset.items
    .map((item) => {
      const bals = locBalances.filter((b) => b.item_id === item.id);
      const dems = locDemands.filter((d) => d.item_id === item.id && d.status === 'open');
      const usable = bals.reduce((s, b) => s + b.usable_qty, 0);
      const reserved = bals.reduce((s, b) => s + b.reserved_qty, 0);
      const held = bals.reduce((s, b) => s + b.held_qty, 0);
      const free = Math.max(0, usable - reserved);
      const netIssued = dems.reduce((s, d) => s + d.net_issued_qty, 0);
      const confirmedInbound = dems.reduce((s, d) => s + d.confirmed_inbound_qty, 0);
      const unconfirmedInbound = dems.reduce((s, d) => s + d.unconfirmed_inbound_qty, 0);
      const approvedDemand = dems.reduce((s, d) => s + d.approved_demand_qty, 0);
      const openRequests = dems.reduce((s, d) => s + d.open_request_qty, 0);

      const supplyEval = evaluateDemandAndSupply({
        approvedDemandQty: approvedDemand,
        netIssuedQty: netIssued,
        allocatedUsableOnHand: reserved,
        confirmedInboundByNeedDate: confirmedInbound,
        unconfirmedInboundOpenOrders: unconfirmedInbound,
        openUnconvertedRequests: openRequests,
      });

      return {
        item,
        usable,
        reserved,
        held,
        free,
        netIssued,
        confirmedInbound,
        unconfirmedInbound,
        totalInbound: confirmedInbound + unconfirmedInbound,
        supplyEval,
        primaryDemand: dems[0] ?? null,
        hasActivity:
          usable > 0 ||
          reserved > 0 ||
          held > 0 ||
          netIssued > 0 ||
          confirmedInbound > 0 ||
          unconfirmedInbound > 0,
      };
    })
    .filter((row) => {
      if (!row.hasActivity && dataset.balances.length > 0) return false;
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return [
        row.item.material_code,
        row.item.name,
        row.item.specification,
        row.primaryDemand?.work_code ?? '',
        row.primaryDemand?.linked_po_ref ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });

  // Distinct item / open action counts (never summing boxes + bags + tools!)
  const itemsAtRisk = materialRows.filter((r) => r.supplyEval.hasDeliveryRisk);
  const itemsNeedingNewRequest = materialRows.filter((r) => r.supplyEval.proposedNewRequest > 0);
  const lastMovement = locMovements[0] ?? dataset.movements[0] ?? null;

  const heldLotsCount = dataset.balances.filter((b) => b.held_qty > 0).length;
  const incomingTransfersCount = dataset.transfers.filter(
    (t) => t.status === 'in_transit' || t.status === 'partially_received',
  ).length;
  const countDiffsCount = dataset.counts.filter(
    (c) => c.status === 'pending_approval' || c.status === 'recount_requested',
  ).length;
  const toolsDueCount = dataset.tools.filter(
    (t) => t.status === 'checked_out' || t.status === 'under_inspection',
  ).length;
  const overdueToolsCount = dataset.tools.filter((t) => isToolOverdue(t, todayIso)).length;

  const primaryRisk = itemsAtRisk[0] ?? null;
  const workCodeLabel = locDemands[0]?.work_code || 'FIN-01';
  const zoneLabel = locDemands[0]?.zone_name || 'Ground floor';
  const allReservedForWork =
    materialRows.length > 0 && materialRows.every((r) => r.free === 0 && r.reserved > 0);

  const handleLoadPilot = () => {
    setPilotErr('');
    setPilotMsg('');
    startTransition(async () => {
      const res = await seedSilangInventoryPilotAction();
      if (res.ok) setPilotMsg(res.message ?? 'Pilot loaded.');
      else setPilotErr(res.error ?? 'Failed to load pilot.');
    });
  };

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>{selectedLocation ? selectedLocation.name : 'Site inventory'}</h1>
          <p className={styles.pageSub}>
            {selectedLocation?.project_code || 'PS-026'} /{' '}
            {selectedLocation?.project_name || 'Silang Residence'} · {zoneLabel} / {workCodeLabel} ·{' '}
            {formatShortDate(todayIso)}
          </p>
        </div>

        <div className={styles.actions}>
          <Link href="/inventory/movements/new?tab=receive" className={styles.btnOutline}>
            Receive goods
          </Link>
          <Link href="/inventory/movements/new" className={styles.btnPrimary}>
            Issue or return ›
          </Link>
        </div>
      </div>

      {!dataset.schemaReady && (
        <div className={styles.statusWarn} role="status">
          <strong>Database migration required:</strong> Run{' '}
          <code>supabase/migrations/010_inventory_schema.sql</code> in Supabase SQL Editor to enable
          persistent stock balances, transfers, tool custody, and blind physical counts.
        </div>
      )}

      {dataset.schemaReady && dataset.balances.length === 0 && canEdit && (
        <div className={inv.goldBanner} style={{ marginBottom: '18px' }}>
          <div>
            <h3>Ready for Silang Residence &amp; Carmona Pilot</h3>
            <p>
              Load the illustrative FIN-01 tile delivery (9 in store · 8 net issued · 11 inbound),
              Carmona adhesive transfer (TR-0036), tools TL-0042..TL-0054, and count CT-0019 to
              explore every screen immediately.
            </p>
          </div>
          <button
            type="button"
            className={styles.btnPrimary}
            disabled={pending}
            onClick={handleLoadPilot}
          >
            {pending ? 'Loading pilot…' : 'Load Silang Pilot Data'}
          </button>
        </div>
      )}

      {pilotMsg && <div className={styles.statusOk}>{pilotMsg}</div>}
      {pilotErr && <div className={styles.statusErr}>{pilotErr}</div>}

      {/* Location Switcher & Global Search */}
      <div className={styles.filterBar} style={{ marginBottom: '16px' }}>
        <select
          aria-label="Select site or warehouse"
          className={styles.select}
          value={locationId}
          onChange={(e) => setLocationId(e.target.value)}
        >
          <option value="">All locations ({dataset.locations.length})</option>
          {dataset.locations.map((loc) => (
            <option key={loc.id} value={loc.id}>
              {loc.name} ({loc.project_code || loc.code})
            </option>
          ))}
        </select>

        <input
          type="search"
          className={styles.input}
          placeholder="Search material code, name, work package, or PO…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ minWidth: '280px', flex: 1 }}
        />

        {canEdit && dataset.schemaReady && dataset.balances.length > 0 && (
          <button
            type="button"
            className={styles.btnOutline}
            disabled={pending}
            onClick={handleLoadPilot}
          >
            {pending ? 'Syncing…' : 'Refresh Pilot Sample'}
          </button>
        )}
      </div>

      {/* Concept 01: 4 Primary KPI Cards (counts of distinct items, never mixed units!) */}
      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Materials tracked</span>
          <strong className={styles.kpiValue}>
            {materialRows.length} {materialRows.length === 1 ? 'item' : 'items'}
          </strong>
          <span className={styles.kpiHint}>
            {zoneLabel} · {workCodeLabel}
          </span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Supply at risk</span>
          <strong className={`${styles.kpiValue} ${itemsAtRisk.length > 0 ? styles.warn : ''}`}>
            {itemsAtRisk.length} {itemsAtRisk.length === 1 ? 'item' : 'items'}
          </strong>
          <span className={styles.kpiHint}>
            {primaryRisk
              ? `${primaryRisk.item.material_code} · ${formatInvUnit(primaryRisk.supplyEval.timingGap, primaryRisk.item.issue_unit)} unconfirmed`
              : 'All confirmed on time'}
          </span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>New requests</span>
          <strong className={styles.kpiValue}>
            {itemsNeedingNewRequest.length} needed
          </strong>
          <span className={styles.kpiHint}>
            {itemsNeedingNewRequest.length === 0
              ? 'All demand already covered'
              : 'Check reservations before ordering'}
          </span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Last stock update</span>
          <strong className={styles.kpiValue}>
            {lastMovement ? formatShortDate(lastMovement.effective_date) : '—'}
          </strong>
          <span className={styles.kpiHint}>
            {lastMovement
              ? `${lastMovement.movement_type.replaceAll('_', ' ')} · ${lastMovement.movement_ref}`
              : 'No posted movements yet'}
          </span>
        </article>
      </section>

      {/* Concept 01: Stock by Material Table */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Stock by material</h2>
          <span style={{ color: '#1c4e80', fontWeight: 700, fontSize: '0.86rem' }}>
            {allReservedForWork ? `All reserved for ${workCodeLabel}` : 'Click any item to open its stock card'}
          </span>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Material</th>
                <th className={styles.num}>In store</th>
                <th className={styles.num}>Reserved</th>
                <th className={styles.num}>Free</th>
                <th className={styles.num}>Net issued</th>
                <th className={styles.num}>Inbound</th>
              </tr>
            </thead>
            <tbody>
              {materialRows.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: '#6b685d', textAlign: 'center', padding: '24px' }}>
                    No material balances at this location yet. Receive goods or load the Silang
                    pilot above.
                  </td>
                </tr>
              ) : (
                materialRows.map((row) => (
                  <tr key={row.item.id}>
                    <td>
                      <Link
                        href={`/inventory/items/${row.item.id}`}
                        style={{ color: '#111210', fontWeight: 700, textDecoration: 'none' }}
                      >
                        <strong>{row.item.material_code}</strong> &nbsp; {row.item.name}
                      </Link>
                      {row.held > 0 && (
                        <div style={{ fontSize: '0.78rem', color: '#b42318' }}>
                          + {formatInvUnit(row.held, row.item.issue_unit)} on hold (excluded from usable)
                        </div>
                      )}
                    </td>
                    <td className={styles.num}>
                      {formatInvUnit(row.usable, row.item.issue_unit)}
                    </td>
                    <td className={styles.num}>
                      {formatInvUnit(row.reserved, row.item.issue_unit)}
                    </td>
                    <td className={styles.num}>{row.free === 0 ? '0' : formatInvUnit(row.free, row.item.issue_unit)}</td>
                    <td className={styles.num}>
                      {row.netIssued === 0 ? '0' : formatInvUnit(row.netIssued, row.item.issue_unit)}
                    </td>
                    <td className={styles.num} style={{ fontWeight: row.totalInbound > 0 ? 800 : 400 }}>
                      {row.totalInbound === 0
                        ? '0'
                        : formatInvUnit(row.totalInbound, row.item.issue_unit)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Concept 01: Gold Timing-Risk Banner */}
      {primaryRisk && (
        <section className={inv.goldBanner} role="status">
          <div>
            <h3>
              Confirm {formatInvUnit(primaryRisk.supplyEval.timingGap, primaryRisk.item.issue_unit)}{' '}
              {primaryRisk.item.name.toLowerCase()} before{' '}
              {primaryRisk.primaryDemand?.need_date
                ? formatShortDate(primaryRisk.primaryDemand.need_date)
                : 'need date'}
            </h3>
            <p>
              {formatInvUnit(primaryRisk.confirmedInbound, primaryRisk.item.issue_unit)} confirmed
              on time. The other{' '}
              {formatInvUnit(primaryRisk.unconfirmedInbound, primaryRisk.item.issue_unit)} still
              open on{' '}
              <strong>{primaryRisk.primaryDemand?.linked_po_ref || 'active purchase order'}</strong>.
            </p>
            <p className={inv.goldBannerSub}>
              {primaryRisk.primaryDemand?.notes ||
                'Procurement should confirm open balance before raising any duplicate order.'}
            </p>
          </div>
          <div className={styles.actions}>
            <Link href="/procurement" className={styles.btnOutline} style={{ background: '#fff' }}>
              Review order ›
            </Link>
            <Link href="/inventory/reservations" className={styles.btnOutline} style={{ background: '#fff' }}>
              Manage supply
            </Link>
          </div>
        </section>
      )}

      {/* Operational Action Queues */}
      <section aria-label="Operational action queues">
        <div className={inv.queueGrid}>
          <Link href="/inventory/transfers" className={inv.queueMini}>
            <span className={inv.queueMiniLabel}>Incoming transfers</span>
            <strong className={inv.queueMiniVal}>{incomingTransfersCount}</strong>
            <span className={inv.queueMiniHint}>Dispatched quantities awaiting receipt</span>
          </Link>

          <Link href="/inventory/movements/new?tab=damaged" className={inv.queueMini}>
            <span className={inv.queueMiniLabel}>Held or damaged</span>
            <strong className={inv.queueMiniVal}>{heldLotsCount}</strong>
            <span className={inv.queueMiniHint}>Excluded from available usable stock</span>
          </Link>

          <Link href="/inventory/counts" className={inv.queueMini}>
            <span className={inv.queueMiniLabel}>Count differences</span>
            <strong className={inv.queueMiniVal}>{countDiffsCount}</strong>
            <span className={inv.queueMiniHint}>Physical counts pending recount or review</span>
          </Link>

          <Link href="/inventory/tools" className={inv.queueMini}>
            <span className={inv.queueMiniLabel}>Tools due / on hold</span>
            <strong className={inv.queueMiniVal}>
              {toolsDueCount}
              {overdueToolsCount > 0 ? ` (${overdueToolsCount} overdue)` : ''}
            </strong>
            <span className={inv.queueMiniHint}>Track custodian, condition &amp; returns</span>
          </Link>
        </div>
      </section>

      {/* Recent Posted Movements */}
      {locMovements.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Recent posted stock movements</h2>
            <Link href="/inventory/movements/new" className={`${styles.btnOutline} ${styles.btnSmall}`}>
              Post movement ›
            </Link>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Ref</th>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Material · Lot</th>
                  <th className={styles.num}>Qty</th>
                  <th>Recipient / Notes</th>
                  <th>Slip</th>
                </tr>
              </thead>
              <tbody>
                {locMovements.slice(0, 8).map((mv) => {
                  const it = itemMap.get(mv.item_id);
                  return (
                    <tr key={mv.id}>
                      <td><strong>{mv.movement_ref}</strong></td>
                      <td>{formatShortDate(mv.effective_date)}</td>
                      <td>{mv.movement_type.replaceAll('_', ' ')}</td>
                      <td>
                        {it ? `${it.material_code} ${it.name}` : mv.item_id} · {mv.lot_shade}
                      </td>
                      <td className={styles.num}>{formatInvUnit(mv.qty, mv.unit_snapshot)}</td>
                      <td>{mv.recipient_name || mv.reason || mv.condition_note}</td>
                      <td>
                        <a
                          href={`/api/inventory/forms/material-slip?id=${mv.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${styles.btnOutline} ${styles.btnSmall}`}
                        >
                          Print A4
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
        <strong>Stock rule:</strong> Reserved stock stays available to its assigned task and is
        excluded from free stock for other projects. Issuing materials never creates automatic cash
        postings or site diary installation progress.
      </p>
    </>
  );
}
