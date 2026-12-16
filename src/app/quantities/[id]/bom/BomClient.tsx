'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatPhp, type UserRole } from '@/domain/cashflow';
import {
  formatRevCode,
  formatUnitQty,
  pluralizePack,
} from '@/domain/quantities';
import type { QuantitySetDetailDataset } from '@/lib/quantities/dal';
import { addResourceToWorkItemAction, type QtyActionResult } from '../../actions';
import styles from '@/app/estimates/estimates.module.css';
import qStyles from '../../quantities.module.css';

const initialResult: QtyActionResult = { ok: false, message: '' };

export function BomClient({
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

  const activeWorkItem = detail.evaluation.workItems[0] ?? null;
  const bomGroups = detail.evaluation.bomGroups;
  const [selectedKey, setSelectedKey] = useState(bomGroups[0]?.groupKey ?? '');
  const [showAddRes, setShowAddRes] = useState(false);

  const [addState, addAction, addPending] = useActionState(
    addResourceToWorkItemAction,
    initialResult,
  );

  const selectedBom = bomGroups.find((b) => b.groupKey === selectedKey) ?? bomGroups[0] ?? null;
  const revCode = formatRevCode(detail.activeRevision.revision_no);
  const workCode = activeWorkItem?.workItem.work_code ?? 'FIN-01';

  return (
    <>
      {/* Concept 03 Header */}
      <div className={styles.pageHead}>
        <div>
          <h1>Bill of Materials</h1>
          <p className={styles.pageSub}>
            {detail.set.project_name} / {detail.set.project_code} / {detail.set.location_zone} •{' '}
            {workCode} / {revCode}
          </p>
        </div>
        <div className={styles.actions}>
          <Link href={`/quantities/${detail.set.id}/takeoff`} className={styles.btnOutline}>
            Source rooms
          </Link>
          <Link href={`/quantities/${detail.set.id}/requests`} className={styles.btnPrimary}>
            Check supply ›
          </Link>
        </div>
      </div>

      {addState.message && (
        <div className={addState.ok ? styles.statusOk : styles.statusErr} role="status">
          {addState.message}
        </div>
      )}

      {detail.evaluation.releaseBlockers.length > 0 && (
        <div className={styles.statusWarn} role="status">
          <strong>BOM Release Blockers:</strong> {detail.evaluation.releaseBlockers.join(' ')}
        </div>
      )}

      {/* Concept 03 Main Table Card: Full package requirement */}
      <section className={styles.panel} style={{ display: 'grid', gap: '16px' }}>
        <div className={styles.panelHead}>
          <div>
            <h2>Full package requirement</h2>
          </div>
          <div className={styles.actions}>
            <span className={styles.kpiHint}>Before stock deductions</span>
            {canEdit && activeWorkItem && (
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() => setShowAddRes((v) => !v)}
              >
                {showAddRes ? 'Hide Form' : '+ Add Material'}
              </button>
            )}
          </div>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Material</th>
                <th className={styles.num}>Adjusted demand</th>
                <th className={styles.num}>Pack basis</th>
                <th className={styles.num}>Full need</th>
                <th className={styles.num}>Price / pack</th>
                <th className={styles.num}>Cost</th>
              </tr>
            </thead>
            <tbody>
              {bomGroups.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '22px' }}>
                    {activeWorkItem?.isPreliminaryOnly
                      ? 'Preliminary rate reference only (B01) — no detailed materials invented.'
                      : activeWorkItem?.isSubcontractAllIn
                        ? 'Supply-and-install subcontract mode active (B11) — materials excluded from BOM purchase totals.'
                        : 'No material resources assigned to this work package yet.'}
                  </td>
                </tr>
              ) : (
                bomGroups.map((b) => (
                  <tr
                    key={b.groupKey}
                    className={selectedBom?.groupKey === b.groupKey ? qStyles.rowSelected : undefined}
                    onClick={() => setSelectedKey(b.groupKey)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>
                      <strong>
                        {b.materialCode} · {b.materialName}
                      </strong>
                      {b.requiresBatchIsolation && (
                        <div className={styles.kpiHint}>Batch isolated: {b.batchGroup}</div>
                      )}
                      {(b.priceMissing || b.priceExpired) && (
                        <div>
                          <span className={`${styles.badge} ${styles.badgeRed}`}>
                            {b.priceMissing ? 'Missing rate' : `Expired ${b.priceExpiresOn}`}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className={styles.num}>{formatUnitQty(b.adjustedDemand, b.demandUnit)}</td>
                    <td className={styles.num}>
                      {b.packContent === 1 && b.demandUnit === b.packUnit
                        ? `1 ${b.packUnit}`
                        : `${formatUnitQty(b.packContent, b.demandUnit)} / ${b.packUnit}`}
                    </td>
                    <td className={styles.num}>
                      <strong>{pluralizePack(b.fullNeedPacks, b.packUnit)}</strong>
                    </td>
                    <td className={styles.num}>
                      {b.priceMissing ? '—' : formatPhp(b.pricePerPackCents, { wholeOnly: true })}
                    </td>
                    <td className={styles.num}>
                      <strong>{formatPhp(b.totalMaterialCostCents, { wholeOnly: true })}</strong>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Dark Total Material Cost Bar (Concept 03) */}
        <div className={qStyles.darkBar}>
          <span>Total material cost</span>
          <span className={qStyles.darkBarValue}>
            {formatPhp(detail.evaluation.totalMaterialCostCents, { wholeOnly: true })}
          </span>
        </div>
      </section>

      {/* Concept 03 Bottom Card: Why N boxes? 4-Step Conversion & Packaging Surplus */}
      {selectedBom && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Why {pluralizePack(selectedBom.fullNeedPacks, selectedBom.packUnit)}?</h2>
            <span className={`${styles.badge} ${styles.badgeBlue}`}>
              {selectedBom.materialCode} · {selectedBom.materialName}
            </span>
          </div>

          <div className={qStyles.pipelineRow}>
            <div className={qStyles.pipelineStep}>
              <span className={qStyles.pipelineLabel}>Net surface / base demand</span>
              <strong className={qStyles.pipelineVal}>
                {formatUnitQty(selectedBom.netSurfaceOrBaseDemand, selectedBom.demandUnit)}
              </strong>
              <span className={qStyles.pipelineSub}>
                Source work: {selectedBom.sourceWorkCodes.join(', ')}
              </span>
            </div>

            <span className={qStyles.pipelineArrow} aria-hidden="true">
              →
            </span>

            <div className={qStyles.pipelineStep}>
              <span className={qStyles.pipelineLabel}>Cutting / waste allowance</span>
              <strong className={qStyles.pipelineVal}>
                +{formatUnitQty(selectedBom.wasteAllowanceQty, selectedBom.demandUnit)}
              </strong>
              <span className={qStyles.pipelineSub}>
                {selectedBom.wastePctDisplay}% of base demand
              </span>
            </div>

            <span className={qStyles.pipelineArrow} aria-hidden="true">
              →
            </span>

            <div className={qStyles.pipelineStep}>
              <span className={qStyles.pipelineLabel}>Pack conversion</span>
              <strong className={qStyles.pipelineVal}>
                {selectedBom.rawPacksExact.toFixed(2)} {selectedBom.packUnit}
                {selectedBom.packUnit === 'box' ? 'es' : 's'}
              </strong>
              <span className={qStyles.pipelineSub}>
                {formatUnitQty(selectedBom.adjustedDemand, selectedBom.demandUnit)} ÷{' '}
                {selectedBom.packContent}
              </span>
            </div>

            <span className={qStyles.pipelineArrow} aria-hidden="true">
              →
            </span>

            <div className={qStyles.pipelineStep}>
              <span className={qStyles.pipelineLabel}>Whole {selectedBom.packUnit}s</span>
              <strong className={`${qStyles.pipelineVal} ${qStyles.pipelineValGreen}`}>
                {pluralizePack(selectedBom.fullNeedPacks, selectedBom.packUnit)}
              </strong>
              <span className={qStyles.pipelineSub}>
                {formatUnitQty(selectedBom.coveredDemandByPacks, selectedBom.demandUnit)} coverage
              </span>
            </div>
          </div>

          <div className={qStyles.surplusStrip}>
            Packaging surplus &nbsp;&nbsp; {selectedBom.coveredDemandByPacks.toFixed(2)} −{' '}
            {selectedBom.adjustedDemand.toFixed(2)} ={' '}
            {formatUnitQty(selectedBom.packagingSurplusDemand, selectedBom.demandUnit)}
          </div>
        </section>
      )}

      {/* Optional Add Resource Form */}
      {showAddRes && canEdit && activeWorkItem && (
        <form action={addAction} className={styles.panel} style={{ display: 'grid', gap: '12px' }}>
          <input type="hidden" name="qty_set_id" value={detail.set.id} />
          <input type="hidden" name="revision_id" value={detail.activeRevision.id} />
          <input type="hidden" name="work_item_id" value={activeWorkItem.workItem.id} />
          <h2>Add Material Resource to {workCode}</h2>
          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              Material Code
              <input name="material_code" required placeholder="e.g. T-02" />
            </label>
            <label className={styles.field}>
              Material Name
              <input name="material_name" required placeholder="e.g. Tile Trim" />
            </label>
            <label className={styles.field}>
              Consumption per work unit
              <input name="consumption_per_unit" required inputMode="decimal" placeholder="1.0" />
            </label>
            <label className={styles.field}>
              Demand Unit
              <input name="demand_unit" defaultValue="sqm" />
            </label>
            <label className={styles.field}>
              Cutting / Waste Allowance (%)
              <input name="waste_pct" inputMode="decimal" defaultValue="0" />
            </label>
            <label className={styles.field}>
              Allowance Basis (B08 guard)
              <select name="waste_included_in_consumption" defaultValue="false">
                <option value="false">Apply waste % above to consumption</option>
                <option value="true">Consumption already includes waste (blocks duplicate %)</option>
              </select>
            </label>
            <label className={styles.field}>
              Pack Content (must be &gt; 0 — B09)
              <input name="pack_content" required inputMode="decimal" defaultValue="1" />
            </label>
            <label className={styles.field}>
              Pack Unit
              <input name="pack_unit" required defaultValue="pcs" />
            </label>
            <label className={styles.field}>
              Price per Pack (₱)
              <input name="price_per_pack_php" inputMode="decimal" placeholder="320" />
            </label>
            <label className={styles.field}>
              Batch Sharing (B07)
              <select name="requires_batch_isolation" defaultValue="false">
                <option value="false">Share compatible leftovers across rooms</option>
                <option value="true">Isolate batch / shade group independently</option>
              </select>
            </label>
          </div>
          <div className={styles.actions}>
            <button type="submit" className={styles.btnPrimary} disabled={addPending}>
              {addPending ? 'Adding…' : 'Add Material to BOM'}
            </button>
          </div>
        </form>
      )}

      <div className={qStyles.designNote}>
        <span>
          <strong>PACKAGING NOTE:</strong>{' '}
          {selectedBom
            ? `The ${formatUnitQty(selectedBom.packagingSurplusDemand, selectedBom.demandUnit)} packaging surplus is separate from the ${formatUnitQty(selectedBom.wasteAllowanceQty, selectedBom.demandUnit)} cutting allowance.`
            : 'Packaging surplus is tracked separately from cutting allowance and never changes billed BOQ work.'}
        </span>
        <span>Revision {revCode}</span>
      </div>
    </>
  );
}
