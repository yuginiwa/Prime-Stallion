'use client';

import { useActionState } from 'react';
import type { UserRole } from '@/domain/cashflow';
import { LOCATION_TYPE_LABELS } from '@/domain/inventory';
import type { InventoryDataset } from '@/lib/inventory/dal';
import {
  saveCatalogItemAction,
  saveLocationAction,
  type InvActionState,
} from '../actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: InvActionState = { ok: false };

export function SettingsClient({
  role,
  dataset,
}: {
  role: UserRole;
  dataset: InventoryDataset;
}) {
  const isAdmin = role === 'admin';
  const [locState, locAction, locPending] = useActionState(saveLocationAction, INIT_STATE);
  const [itemState, itemAction, itemPending] = useActionState(saveCatalogItemAction, INIT_STATE);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Inventory locations, catalog &amp; rules</h1>
          <p className={styles.pageSub}>
            Register warehouses, site stores, and bins; manage verified BOM pack conversions, lot
            tracking requirements, and minimum stock thresholds.
          </p>
        </div>
      </div>

      {locState.error && <div className={styles.statusErr}>{locState.error}</div>}
      {locState.ok && <div className={styles.statusOk}>{locState.message}</div>}
      {itemState.error && <div className={styles.statusErr}>{itemState.error}</div>}
      {itemState.ok && <div className={styles.statusOk}>{itemState.message}</div>}

      {/* Registered Locations */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Locations &amp; site stores ({dataset.locations.length})</h2>
        </div>
        <div className={styles.tableWrap} style={{ marginBottom: '18px' }}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Type</th>
                <th>Linked Project</th>
                <th>Default Bin</th>
                <th>Custodian / Backup</th>
              </tr>
            </thead>
            <tbody>
              {dataset.locations.map((l) => (
                <tr key={l.id}>
                  <td><strong>{l.code}</strong></td>
                  <td>{l.name}</td>
                  <td>{LOCATION_TYPE_LABELS[l.location_type]}</td>
                  <td>{l.project_code} {l.project_name ? `· ${l.project_name}` : ''}</td>
                  <td>{l.default_bin}</td>
                  <td>
                    {l.custodian_name || '—'}
                    {l.backup_custodian_name ? ` / ${l.backup_custodian_name}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {isAdmin && (
          <form action={locAction} className={styles.formGrid}>
            <label className={styles.field}>
              <span className={styles.label}>Location code</span>
              <input name="code" className={styles.input} placeholder="ST-NUVALI" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Location name</span>
              <input name="name" className={styles.input} placeholder="Nuvali site store" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Type</span>
              <select name="location_type" className={styles.select} defaultValue="site_store">
                <option value="warehouse">Central Warehouse</option>
                <option value="site_store">Site Store</option>
                <option value="cage">Site Cage</option>
                <option value="bin">Storage Bin</option>
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Linked project code</span>
              <input name="project_code" className={styles.input} placeholder="PS-028" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Custodian</span>
              <input name="custodian_name" className={styles.input} placeholder="Site Storekeeper" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Default bin</span>
              <input name="default_bin" className={styles.input} defaultValue="B-01" />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={locPending}>
                {locPending ? 'Saving…' : 'Save Location'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Catalog Items & Pack Conversions */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Material catalog &amp; verified pack conversions ({dataset.items.length})</h2>
        </div>
        <div className={styles.tableWrap} style={{ marginBottom: '18px' }}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Code</th>
                <th>Material</th>
                <th>Units (Base / Issue)</th>
                <th className={styles.num}>Pack factor</th>
                <th>Controls</th>
                <th className={styles.num}>Min / Target</th>
              </tr>
            </thead>
            <tbody>
              {dataset.items.map((it) => (
                <tr key={it.id}>
                  <td><strong>{it.material_code}</strong></td>
                  <td>
                    <strong>{it.name}</strong>
                    <div style={{ fontSize: '0.78rem', color: '#6b685d' }}>{it.specification}</div>
                  </td>
                  <td>{it.base_unit} / <strong>{it.issue_unit}</strong></td>
                  <td className={styles.num}>{it.pack_factor}</td>
                  <td>
                    {it.conversion_verified ? 'Verified' : 'Unverified (Blocked)'}
                    {it.requires_lot_shade ? ' · Lot/Shade req' : ''}
                    {it.requires_whole_unit ? ' · Whole units' : ''}
                  </td>
                  <td className={styles.num}>
                    {it.min_stock_qty} / {it.target_stock_qty}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {isAdmin && (
          <form action={itemAction} className={styles.formGrid}>
            <label className={styles.field}>
              <span className={styles.label}>BOM material code</span>
              <input name="material_code" className={styles.input} placeholder="C-01" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Material name</span>
              <input name="name" className={styles.input} placeholder="Portland cement" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Specification</span>
              <input name="specification" className={styles.input} placeholder="Type 1 · 40 kg bag" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Issue unit</span>
              <input name="issue_unit" className={styles.input} defaultValue="bag" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Pack factor</span>
              <input type="number" step="0.01" name="pack_factor" className={styles.input} defaultValue="1" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Conversion verified?</span>
              <select name="conversion_verified" className={styles.select} defaultValue="true">
                <option value="true">Verified (issuable)</option>
                <option value="false">Unverified (block issues until verified)</option>
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Require lot / shade?</span>
              <select name="requires_lot_shade" className={styles.select} defaultValue="false">
                <option value="false">No</option>
                <option value="true">Yes (enforce exact shade match)</option>
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Min / Target warehouse stock</span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input type="number" name="min_stock_qty" className={styles.input} defaultValue="0" placeholder="Min" />
                <input type="number" name="target_stock_qty" className={styles.input} defaultValue="0" placeholder="Target" />
              </div>
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={itemPending}>
                {itemPending ? 'Saving…' : 'Save Catalog Item'}
              </button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
