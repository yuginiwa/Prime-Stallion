'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatPhp, type UserRole } from '@/domain/cashflow';
import {
  QTY_PRICING_MODE_LABELS,
  formatRevCode,
  formatUnitQty,
  type QtyPricingMode,
  type QtySellingMethod,
} from '@/domain/quantities';
import type { QuantitySetDetailDataset } from '@/lib/quantities/dal';
import { updateWorkItemPricingAction, type QtyActionResult } from '../../actions';
import styles from '@/app/estimates/estimates.module.css';
import qStyles from '../../quantities.module.css';

const initialResult: QtyActionResult = { ok: false, message: '' };

export function BoqClient({
  role,
  detail,
}: {
  role: UserRole;
  detail: QuantitySetDetailDataset;
}) {
  const canEdit =
    (role === 'admin' || role === 'encoder') &&
    detail.activeRevision.status !== 'released' &&
    detail.activeRevision.status !== 'superseded';

  const active = detail.evaluation.workItems[0] ?? null;
  const revCode = formatRevCode(detail.activeRevision.revision_no);
  const [showEditor, setShowEditor] = useState(false);

  const [state, action, pending] = useActionState(updateWorkItemPricingAction, initialResult);

  if (!active) {
    return (
      <section className={styles.panel}>
        <h1>Bill of Quantities</h1>
        <p className={styles.kpiHint}>No work item found in this revision.</p>
      </section>
    );
  }

  const wi = active.workItem;
  const unit = wi.work_unit;
  const roomCount = active.measurements.length;
  const packagedItemCount = detail.evaluation.bomGroups.length;

  return (
    <>
      {/* Concept 02 Header */}
      <div className={styles.pageHead}>
        <div>
          <h1>Bill of Quantities</h1>
          <p className={styles.pageSub}>
            {detail.set.project_name} / {detail.set.project_code} / {detail.set.location_zone} •{' '}
            {wi.work_code} / {revCode}
          </p>
        </div>
        <div className={styles.actions}>
          <a
            href={`/api/quantities/${detail.set.id}/export?type=client_boq_pdf&rev=${detail.activeRevision.revision_no}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Client preview
          </a>
          <Link href={`/quantities/${detail.set.id}/bom`} className={styles.btnPrimary}>
            Materials ›
          </Link>
        </div>
      </div>

      {state.message && (
        <div className={state.ok ? styles.statusOk : styles.statusErr} role="status">
          {state.message}
        </div>
      )}

      {/* Concept 02 4 KPI Cards */}
      <section className={styles.kpiGrid}>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Measured work</span>
          <strong className={styles.kpiValue}>{formatUnitQty(active.installedQty, unit)}</strong>
          <span className={styles.kpiHint}>
            {active.isPreliminaryOnly
              ? 'Preliminary area only (B01)'
              : `${roomCount} room${roomCount === 1 ? '' : 's'}`}
          </span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Direct cost</span>
          <strong className={styles.kpiValue}>
            {formatPhp(active.directCostCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>
            {active.installedQty > 0
              ? `${formatPhp(active.directUnitCostCents, { wholeOnly: true })} per ${unit === 'sqm' ? 'm²' : unit}`
              : 'No quantity'}
          </span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Selling rate</span>
          <strong className={styles.kpiValue}>
            {formatPhp(active.sellingRateCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>Per {unit === 'sqm' ? 'm²' : unit} installed</span>
        </article>

        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Selling amount</span>
          <strong className={styles.kpiValue}>
            {formatPhp(active.sellingAmountCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>
            {active.isComparisonOnly
              ? `Included in ${wi.parent_scope_ref || 'house package'} (comparison only)`
              : 'For this package only'}
          </span>
        </article>
      </section>

      {/* Concept 02 Two-Column Breakdown: Internal Cost vs Client BOQ Preview */}
      <div className={qStyles.splitGrid}>
        {/* Left: INTERNAL COST BREAKDOWN */}
        <section className={styles.panel} style={{ display: 'grid', gap: '14px' }}>
          <div className={styles.panelHead}>
            <h2>Internal cost breakdown</h2>
            <span className={`${styles.badge} ${styles.badgeAmber}`}>Internal only</span>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Component</th>
                  <th>Basis</th>
                  <th className={styles.num}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {active.isSubcontractAllIn ? (
                  <tr>
                    <td>
                      <strong>Supply-and-install subcontract</strong>
                    </td>
                    <td>
                      {formatUnitQty(active.installedQty, unit)} ×{' '}
                      {formatPhp(wi.subcontract_rate_cents, { wholeOnly: true })} (materials &amp;
                      labor excluded from BOM — B11)
                    </td>
                    <td className={styles.num}>
                      <strong>{formatPhp(active.subcontractCostCents, { wholeOnly: true })}</strong>
                    </td>
                  </tr>
                ) : active.isPreliminaryOnly ? (
                  <tr>
                    <td colSpan={3} className={styles.kpiHint}>
                      Preliminary rate reference only (B01) — zero invented material breakdown.
                    </td>
                  </tr>
                ) : (
                  <>
                    <tr>
                      <td>
                        <strong>Materials</strong>
                      </td>
                      <td>
                        {packagedItemCount} packaged item{packagedItemCount === 1 ? '' : 's'}
                      </td>
                      <td className={styles.num}>
                        <strong>{formatPhp(active.materialCostCents, { wholeOnly: true })}</strong>
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <strong>Labor</strong>
                      </td>
                      <td>
                        {formatUnitQty(active.installedQty, unit)} ×{' '}
                        {formatPhp(wi.labor_rate_cents, { wholeOnly: true })}
                      </td>
                      <td className={styles.num}>
                        <strong>{formatPhp(active.laborCostCents, { wholeOnly: true })}</strong>
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <strong>Equipment</strong>
                      </td>
                      <td>Fixed allowance</td>
                      <td className={styles.num}>
                        <strong>{formatPhp(active.equipmentCostCents, { wholeOnly: true })}</strong>
                      </td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>

          <div className={qStyles.darkBar}>
            <span>Direct cost</span>
            <span className={qStyles.darkBarValue}>
              {formatPhp(active.directCostCents, { wholeOnly: true })}
            </span>
          </div>

          <div>
            <strong>
              {formatPhp(active.internalSpreadCents, { wholeOnly: true })} remains before overhead
              and other adjustments.
            </strong>
            <div className={styles.kpiHint}>
              Review the full scope before approving the selling rate. Keep this spread internal.
            </div>
          </div>

          {canEdit && (
            <div>
              <button
                type="button"
                className={styles.btnOutline}
                onClick={() => setShowEditor((v) => !v)}
              >
                {showEditor ? 'Hide Cost & Commercial Settings' : 'Edit Rates, Mode & Overlap Rules'}
              </button>
            </div>
          )}
        </section>

        {/* Right: CLIENT BOQ PREVIEW */}
        <section className={styles.panel} style={{ display: 'grid', gap: '14px' }}>
          <div className={styles.panelHead}>
            <h2>Client BOQ preview</h2>
            <span className={`${styles.badge} ${styles.badgeGreen}`}>Client-safe allowlist</span>
          </div>

          <div>
            <div
              style={{
                fontSize: '0.74rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                color: '#8a5612',
                textTransform: 'uppercase',
              }}
            >
              {wi.work_code} / {wi.trade.toUpperCase()}
            </div>
            <h3 style={{ margin: '4px 0 2px', fontSize: '1.15rem' }}>{wi.title}</h3>
            <div className={styles.kpiHint}>{wi.location_label || detail.set.location_zone}</div>
          </div>

          <div style={{ display: 'grid', gap: '8px', padding: '10px 0', borderTop: '1px solid #eceae2', borderBottom: '1px solid #eceae2' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.92rem' }}>
              <span className={styles.kpiHint}>Installed quantity</span>
              <strong>{formatUnitQty(active.installedQty, unit)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.92rem' }}>
              <span className={styles.kpiHint}>Selling rate</span>
              <strong>
                {formatPhp(active.sellingRateCents, { wholeOnly: true })}/
                {unit === 'sqm' ? 'm²' : unit}
              </strong>
            </div>
          </div>

          <div className={qStyles.darkBar}>
            <span>Line amount</span>
            <span className={qStyles.darkBarValue}>
              {formatPhp(active.sellingAmountCents, { wholeOnly: true })}
            </span>
          </div>

          <div style={{ fontSize: '0.86rem', color: '#8a5612' }}>
            <strong>
              {active.isComparisonOnly
                ? `Already included in ${wi.parent_scope_ref || 'the house package'} — excluded from additional quotation total (B19).`
                : `Check for overlap with ${wi.parent_scope_ref || 'the house package'}`}
            </strong>
            <div className={styles.kpiHint}>
              {active.isComparisonOnly
                ? `Addable quotation amount: ${formatPhp(detail.evaluation.addableQuoteSellingCents, { wholeOnly: true })}.`
                : 'before adding this line to a quotation.'}
            </div>
          </div>
        </section>
      </div>

      {/* Editable Cost Build-Up & Commercial Controls */}
      {showEditor && canEdit && (
        <form action={action} className={styles.panel} style={{ display: 'grid', gap: '12px' }}>
          <input type="hidden" name="qty_set_id" value={detail.set.id} />
          <input type="hidden" name="work_item_id" value={wi.id} />
          <h2>Edit Work Item Costing, Pricing Mode &amp; Overlap Control</h2>
          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              Work Title
              <input name="title" required defaultValue={wi.title} />
            </label>
            <label className={styles.field}>
              Pricing Mode (B01 / B04 / B11)
              <select name="pricing_mode" defaultValue={wi.pricing_mode}>
                {(Object.keys(QTY_PRICING_MODE_LABELS) as QtyPricingMode[]).map((m) => (
                  <option key={m} value={m}>
                    {QTY_PRICING_MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              Labor Rate (₱/{unit})
              <input
                name="labor_rate_php"
                inputMode="decimal"
                defaultValue={(wi.labor_rate_cents / 100).toFixed(2)}
              />
            </label>
            <label className={styles.field}>
              Equipment Fixed Allowance (₱)
              <input
                name="equipment_fixed_php"
                inputMode="decimal"
                defaultValue={(wi.equipment_fixed_cents / 100).toFixed(2)}
              />
            </label>
            <label className={styles.field}>
              Subcontract All-In Rate (₱/{unit} — when Subcontract mode active)
              <input
                name="subcontract_rate_php"
                inputMode="decimal"
                defaultValue={(wi.subcontract_rate_cents / 100).toFixed(2)}
              />
            </label>
            <label className={styles.field}>
              Selling Method
              <select name="selling_method" defaultValue={wi.selling_method as QtySellingMethod}>
                <option value="manual_rate">Manual selling rate (₱/{unit})</option>
                <option value="cost_markup">Cost markup (%)</option>
                <option value="target_margin">Target gross margin (%)</option>
              </select>
            </label>
            <label className={styles.field}>
              Selling Rate (₱/{unit})
              <input
                name="selling_rate_php"
                inputMode="decimal"
                defaultValue={(wi.selling_rate_cents / 100).toFixed(2)}
              />
            </label>
            <label className={styles.field}>
              Markup or Target Margin (%)
              <input
                name="markup_or_margin_pct"
                inputMode="decimal"
                defaultValue={String(wi.markup_or_margin_pct)}
              />
            </label>
            <label className={styles.field}>
              Parent Scope Overlap Guard (B19)
              <select
                name="is_included_in_parent_package"
                defaultValue={wi.is_included_in_parent_package ? 'true' : 'false'}
              >
                <option value="false">Standalone addable BOQ line</option>
                <option value="true">
                  Already included in parent house package (comparison only — do not double-charge)
                </option>
              </select>
            </label>
            <label className={styles.field}>
              Parent Scope Reference
              <input name="parent_scope_ref" defaultValue={wi.parent_scope_ref || 'House package'} />
            </label>
          </div>
          <label className={styles.field}>
            Work Description (shown on Client BOQ)
            <input name="work_description" defaultValue={wi.work_description} />
          </label>
          <label className={styles.field}>
            Measurement Notes
            <input name="measurement_notes" defaultValue={wi.measurement_notes} />
          </label>
          <label className={styles.field}>
            Client Exclusions
            <input name="exclusions_text" defaultValue={wi.exclusions_text} />
          </label>
          <label className={styles.field}>
            Internal Commercial Notes (stripped from Client BOQ — B17)
            <input name="internal_notes" defaultValue={wi.internal_notes} />
          </label>
          <div className={styles.actions}>
            <button type="submit" className={styles.btnPrimary} disabled={pending}>
              {pending ? 'Saving…' : 'Save Cost & Pricing Rules'}
            </button>
          </div>
        </form>
      )}

      <div className={qStyles.designNote}>
        <span>
          <strong>COMMERCIAL NOTE:</strong> If the finish is already included in the house price,
          mark it for comparison only so it is never billed twice.
        </span>
        <span>Revision {revCode}</span>
      </div>
    </>
  );
}
