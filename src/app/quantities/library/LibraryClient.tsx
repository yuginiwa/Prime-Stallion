'use client';

import { useActionState, useState } from 'react';
import { formatPhp, type UserRole } from '@/domain/cashflow';
import type { QtyMaterialLibraryRow, QtyWorkTemplateRow } from '@/domain/quantities';
import { saveLibraryMaterialAction, type QtyActionResult } from '../actions';
import styles from '@/app/estimates/estimates.module.css';

const initialResult: QtyActionResult = { ok: false, message: '' };

export function LibraryClient({
  role,
  materials,
  templates,
  todayIso,
  schemaReady,
}: {
  role: UserRole;
  materials: QtyMaterialLibraryRow[];
  templates: QtyWorkTemplateRow[];
  todayIso: string;
  schemaReady: boolean;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [showForm, setShowForm] = useState(false);
  const [state, action, pending] = useActionState(saveLibraryMaterialAction, initialResult);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Material Rate &amp; Trade Template Library</h1>
          <p className={styles.pageSub}>
            Dated supplier quotes, exact pack conversions, minimum order sizes, and approved trade
            consumption templates. Expired rates are flagged automatically on new revisions (B12)
            while preserving older approved issues.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={() => setShowForm((v) => !v)}
          >
            {showForm ? 'Hide Form' : '+ Add / Update Material Rate'}
          </button>
        )}
      </div>

      {!schemaReady && (
        <div className={styles.statusWarn}>
          Run <code>supabase/migrations/007_boq_bom_schema.sql</code> to load and edit library
          materials.
        </div>
      )}

      {state.message && (
        <div className={state.ok ? styles.statusOk : styles.statusErr} role="status">
          {state.message}
        </div>
      )}

      {showForm && canEdit && (
        <form action={action} className={styles.panel} style={{ display: 'grid', gap: '12px' }}>
          <h2>Add or Update Material Specification &amp; Supplier Quote</h2>
          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              Material Code
              <input name="material_code" required placeholder="e.g. T-02" />
            </label>
            <label className={styles.field}>
              Material Name
              <input name="name" required placeholder="e.g. Porcelain Floor Tile 60×60" />
            </label>
            <label className={styles.field}>
              Trade
              <input name="trade" defaultValue="Floor Finishes" />
            </label>
            <label className={styles.field}>
              Demand Unit
              <input name="demand_unit" defaultValue="sqm" placeholder="sqm, kg, bag, pcs" />
            </label>
            <label className={styles.field}>
              Pack Content (per pack)
              <input name="pack_content" required inputMode="decimal" defaultValue="1.44" />
            </label>
            <label className={styles.field}>
              Pack Unit
              <input name="pack_unit" required defaultValue="box" placeholder="box, bag, pack, gal" />
            </label>
            <label className={styles.field}>
              Price per Pack (₱)
              <input name="unit_price_php" required inputMode="decimal" placeholder="960" />
            </label>
            <label className={styles.field}>
              Minimum Order (packs)
              <input name="min_order_packs" inputMode="decimal" defaultValue="1" />
            </label>
            <label className={styles.field}>
              Supplier Name
              <input name="supplier_name" placeholder="e.g. Cavite Tile Center" />
            </label>
            <label className={styles.field}>
              Quote Reference
              <input name="quote_ref" placeholder="e.g. SQ-2026-102" />
            </label>
            <label className={styles.field}>
              Price Valid Until (B12 expiry check)
              <input name="expires_on" type="date" />
            </label>
            <label className={styles.field}>
              Specification Notes
              <input name="specification" placeholder="Dimensions, grade, coverage basis" />
            </label>
          </div>
          <div className={styles.actions}>
            <button type="submit" className={styles.btnPrimary} disabled={pending}>
              {pending ? 'Saving…' : 'Save Material Rate'}
            </button>
          </div>
        </form>
      )}

      <section className={styles.panel}>
        <h2>Materials &amp; Supplier Rates ({materials.length})</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Code &amp; Material</th>
                <th>Pack Conversion</th>
                <th className={styles.num}>Price / Pack</th>
                <th>Supplier &amp; Quote</th>
                <th>Validity</th>
              </tr>
            </thead>
            <tbody>
              {materials.map((m) => {
                const expired = Boolean(m.expires_on && m.expires_on < todayIso);
                return (
                  <tr key={m.id}>
                    <td>
                      <strong>
                        {m.material_code} · {m.name}
                      </strong>
                      <div className={styles.kpiHint}>
                        {m.trade} · {m.specification || 'Standard spec'}
                      </div>
                    </td>
                    <td>
                      {m.pack_content} {m.demand_unit} / {m.pack_unit}
                      {m.min_order_packs > 1 && (
                        <div className={styles.kpiHint}>Min order: {m.min_order_packs}</div>
                      )}
                    </td>
                    <td className={styles.num}>
                      <strong>{formatPhp(m.unit_price_cents, { wholeOnly: true })}</strong>
                    </td>
                    <td>
                      {m.supplier_name || '—'}
                      <div className={styles.kpiHint}>{m.quote_ref || m.delivery_basis}</div>
                    </td>
                    <td>
                      {expired ? (
                        <span className={`${styles.badge} ${styles.badgeRed}`}>
                          Expired {m.expires_on}
                        </span>
                      ) : m.is_sample ? (
                        <span className={`${styles.badge} ${styles.badgeAmber}`}>
                          Sample rate · Valid to {m.expires_on || 'N/A'}
                        </span>
                      ) : (
                        <span className={`${styles.badge} ${styles.badgeGreen}`}>
                          Active · {m.expires_on || 'Open'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.panel}>
        <h2>Approved Trade Resource Templates ({templates.length})</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Template</th>
                <th>Measurement Basis</th>
                <th className={styles.num}>Default Labor</th>
                <th className={styles.num}>Default Selling</th>
                <th>Materials Included</th>
              </tr>
            </thead>
            <tbody>
              {templates.map((t) => (
                <tr key={t.id}>
                  <td>
                    <strong>
                      {t.template_code} · {t.title}
                    </strong>
                    <div className={styles.kpiHint}>
                      {t.trade} · Unit: {t.work_unit}
                    </div>
                  </td>
                  <td>{t.measurement_method}</td>
                  <td className={styles.num}>
                    {formatPhp(t.default_labor_rate_cents, { wholeOnly: true })}/{t.work_unit}
                  </td>
                  <td className={styles.num}>
                    {formatPhp(t.default_selling_rate_cents, { wholeOnly: true })}/{t.work_unit}
                  </td>
                  <td>
                    {t.resource_rules
                      .map((r) => `${r.material_code} (${r.consumption_per_unit} ${r.demand_unit})`)
                      .join(', ') || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
