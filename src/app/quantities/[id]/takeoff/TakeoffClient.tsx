'use client';

import Link from 'next/link';
import { useActionState, useState, useTransition } from 'react';
import type { UserRole } from '@/domain/cashflow';
import {
  evaluateMeasurementInput,
  formatRevCode,
  formatUnitQty,
  type QtyMeasurementMode,
  type QtyMeasurementRow,
  type QtySourceBasis,
} from '@/domain/quantities';
import type { QuantitySetDetailDataset } from '@/lib/quantities/dal';
import {
  deleteMeasurementAction,
  saveMeasurementAction,
  type QtyActionResult,
} from '../../actions';
import styles from '@/app/estimates/estimates.module.css';
import qStyles from '../../quantities.module.css';

const initialResult: QtyActionResult = { ok: false, message: '' };

export function TakeoffClient({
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
  const rows = activeWorkItem?.measurements ?? [];
  const initialRow = rows[rows.length - 1] ?? null;

  const [editingId, setEditingId] = useState<string>(initialRow?.id ?? '');
  const [locationName, setLocationName] = useState(initialRow?.location_name ?? '');
  const [drawingRef, setDrawingRef] = useState(
    initialRow?.drawing_ref ?? 'A-03 · Floor finish plan · Rev 01',
  );
  const [mode, setMode] = useState<QtyMeasurementMode>(
    initialRow?.measurement_mode ?? 'rect_area',
  );
  const [lengthText, setLengthText] = useState(initialRow ? initialRow.length_m.toFixed(2) : '');
  const [widthText, setWidthText] = useState(initialRow ? initialRow.width_m.toFixed(2) : '');
  const [depthText, setDepthText] = useState(initialRow ? initialRow.depth_m.toFixed(2) : '1.00');
  const [repeatText, setRepeatText] = useState(initialRow ? String(initialRow.repeat_count) : '1');
  const [deductText, setDeductText] = useState(
    initialRow ? initialRow.deduction_qty.toFixed(2) : '0.00',
  );
  const [deductAlreadyExcluded, setDeductAlreadyExcluded] = useState(
    initialRow?.deduction_already_excluded ?? false,
  );
  const [directText, setDirectText] = useState(initialRow ? initialRow.direct_qty.toFixed(2) : '');
  const [matSpec, setMatSpec] = useState(
    initialRow?.material_spec_code ?? detail.resources[0]?.material_code ?? 'T-01',
  );
  const [sourceBasis, setSourceBasis] = useState<QtySourceBasis>(
    initialRow?.source_basis ?? 'drawn',
  );
  const [verState, setVerState] = useState<'verified' | 'unverified' | 'flagged'>(
    initialRow?.verification_state ?? 'verified',
  );

  const [saveState, saveAction, savePending] = useActionState(saveMeasurementAction, initialResult);
  const [delMessage, setDelMessage] = useState('');
  const [delPending, startDelTransition] = useTransition();

  function selectRow(row: QtyMeasurementRow) {
    setEditingId(row.id);
    setLocationName(row.location_name);
    setDrawingRef(row.drawing_ref);
    setMode(row.measurement_mode);
    setLengthText(row.length_m.toFixed(2));
    setWidthText(row.width_m.toFixed(2));
    setDepthText(row.depth_m.toFixed(2));
    setRepeatText(String(row.repeat_count));
    setDeductText(row.deduction_qty.toFixed(2));
    setDeductAlreadyExcluded(row.deduction_already_excluded);
    setDirectText(row.direct_qty.toFixed(2));
    setMatSpec(row.material_spec_code);
    setSourceBasis(row.source_basis);
    setVerState(row.verification_state);
  }

  function startNewRoom() {
    setEditingId('');
    setLocationName('');
    setMode('rect_area');
    setLengthText('');
    setWidthText('');
    setDepthText('1.00');
    setRepeatText('1');
    setDeductText('0.00');
    setDeductAlreadyExcluded(false);
    setDirectText('');
    setVerState('verified');
  }

  const liveCalc = evaluateMeasurementInput({
    mode,
    lengthM: Number.parseFloat(lengthText || '0') || 0,
    widthM: Number.parseFloat(widthText || '0') || 0,
    depthM: Number.parseFloat(depthText || '1') || 1,
    repeatCount: Number.parseFloat(repeatText || '1') || 1,
    deductionQty: Number.parseFloat(deductText || '0') || 0,
    deductionAlreadyExcluded: deductAlreadyExcluded,
    directQty: Number.parseFloat(directText || '0') || 0,
    parentMeasurementNotes: activeWorkItem?.workItem.measurement_notes ?? '',
  });

  const revCode = formatRevCode(detail.activeRevision.revision_no);
  const workCode = activeWorkItem?.workItem.work_code ?? 'FIN-01';
  const unit = activeWorkItem?.workItem.work_unit ?? 'sqm';

  return (
    <>
      {/* Concept 01 Header */}
      <div className={styles.pageHead}>
        <div>
          <h1>Measure {(activeWorkItem?.workItem.trade ?? 'work').toLowerCase()}</h1>
          <p className={styles.pageSub}>
            {detail.set.project_name} / {detail.set.project_code} / {detail.set.location_zone} •{' '}
            {workCode} / {revCode}
          </p>
        </div>
        <div className={styles.actions}>
          <Link href={`/quantities/${detail.set.id}/review`} className={styles.btnOutline}>
            Revisions ({revCode})
          </Link>
          <Link href={`/quantities/${detail.set.id}/boq`} className={styles.btnPrimary}>
            Review costs ›
          </Link>
        </div>
      </div>

      {saveState.message && (
        <div className={saveState.ok ? styles.statusOk : styles.statusErr} role="status">
          {saveState.message}
        </div>
      )}
      {delMessage && (
        <div className={styles.statusOk} role="status">
          {delMessage}
        </div>
      )}
      {detail.evaluation.duplicateMeasurements.length > 0 && (
        <div className={styles.statusWarn} role="status">
          <strong>Duplicate measurement warning:</strong>{' '}
          {detail.evaluation.duplicateMeasurements
            .map((d) => `${d.locationName} (${d.elementName} · ${d.trade})`)
            .join(', ')}{' '}
          is measured more than once.
        </div>
      )}

      {/* Concept 01 2-Column Layout */}
      <div className={qStyles.splitGrid}>
        {/* LEFT PANEL: Room measurements + Dark Installed Area bar + Measurement check */}
        <section className={styles.panel} style={{ display: 'grid', gap: '16px' }}>
          <div className={styles.panelHead}>
            <h2>Room measurements</h2>
            {canEdit && (
              <button type="button" className={styles.btnOutline} onClick={startNewRoom}>
                + Add room
              </button>
            )}
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Room</th>
                  <th className={styles.num}>Length</th>
                  <th className={styles.num}>Width</th>
                  <th className={styles.num}>Deduct</th>
                  <th className={styles.num}>Net area</th>
                  {canEdit && <th></th>}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 6 : 5} style={{ textAlign: 'center', padding: '20px' }}>
                      No room measurements yet. Enter dimensions on the right to begin.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr
                      key={r.id}
                      className={editingId === r.id ? qStyles.rowSelected : undefined}
                      onClick={() => selectRow(r)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td>
                        <strong>{r.location_name}</strong>
                        <div className={styles.kpiHint}>
                          {r.drawing_ref || 'No drawing ref'} · {r.verification_state}
                        </div>
                      </td>
                      <td className={styles.num}>{r.length_m.toFixed(2)} m</td>
                      <td className={styles.num}>{r.width_m.toFixed(2)} m</td>
                      <td className={styles.num}>{formatUnitQty(r.deduction_qty, unit)}</td>
                      <td className={styles.num}>
                        <strong>{formatUnitQty(r.net_qty, unit)}</strong>
                      </td>
                      {canEdit && (
                        <td>
                          <button
                            type="button"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            disabled={delPending}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              startDelTransition(async () => {
                                const res = await deleteMeasurementAction(detail.set.id, r.id);
                                setDelMessage(res.message);
                                if (editingId === r.id) startNewRoom();
                              });
                            }}
                          >
                            Remove
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Dark Installed Area Bar (Concept 01) */}
          <div className={qStyles.darkBar}>
            <span>Installed area · {workCode}</span>
            <span className={qStyles.darkBarValue}>
              {formatUnitQty(activeWorkItem?.installedQty ?? 0, unit)}
            </span>
          </div>

          <div>
            <h3 style={{ margin: '0 0 6px', fontSize: '0.96rem' }}>Work description</h3>
            <p style={{ margin: 0, color: '#5b5a52', fontSize: '0.9rem' }}>
              {activeWorkItem?.workItem.work_description ||
                activeWorkItem?.workItem.title ||
                'Supply and install measured finish package.'}
            </p>
          </div>

          <div className={qStyles.checkBox}>
            <h3>Measurement check</h3>
            <p>
              {activeWorkItem?.workItem.measurement_notes ||
                'Rooms using the same material specification and compatible batch share cutting leftovers cleanly.'}
            </p>
            <p>
              Keep the installed area at{' '}
              <strong>{formatUnitQty(activeWorkItem?.installedQty ?? 0, unit)}</strong> for labor
              and client pricing; cutting allowances apply only to physical materials in the BOM.
            </p>
          </div>
        </section>

        {/* RIGHT PANEL: Editing Room Form (Concept 01) */}
        <section className={styles.panel} style={{ display: 'grid', gap: '14px' }}>
          <div className={styles.panelHead}>
            <h2>{locationName || 'New room measurement'}</h2>
            <span className={`${styles.badge} ${styles.badgeAmber}`}>
              {editingId ? 'Editing' : 'Adding'}
            </span>
          </div>

          {activeWorkItem ? (
            <form action={saveAction} style={{ display: 'grid', gap: '12px' }}>
              <input type="hidden" name="qty_set_id" value={detail.set.id} />
              <input type="hidden" name="revision_id" value={detail.activeRevision.id} />
              <input type="hidden" name="work_item_id" value={activeWorkItem.workItem.id} />
              <input type="hidden" name="measurement_id" value={editingId} />
              <input type="hidden" name="trade" value={activeWorkItem.workItem.trade} />
              <input type="hidden" name="element_name" value="Floor surface" />

              <label className={styles.field}>
                Room / Location name
                <input
                  name="location_name"
                  required
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  placeholder="e.g. Dining area"
                />
              </label>

              <label className={styles.field}>
                Drawing reference
                <input
                  name="drawing_ref"
                  value={drawingRef}
                  onChange={(e) => setDrawingRef(e.target.value)}
                  placeholder="A-03 · Floor finish plan · Rev 01"
                />
              </label>

              <div className={styles.fieldGrid}>
                <label className={styles.field}>
                  Measurement type
                  <select
                    name="measurement_mode"
                    value={mode}
                    onChange={(e) => setMode(e.target.value as QtyMeasurementMode)}
                  >
                    <option value="rect_area">Length × Width (Area)</option>
                    <option value="volume">Length × Width × Depth (Volume)</option>
                    <option value="direct">Direct net quantity</option>
                    <option value="count">Count / Pieces</option>
                  </select>
                </label>
                <label className={styles.field}>
                  Source basis
                  <select
                    name="source_basis"
                    value={sourceBasis}
                    onChange={(e) => setSourceBasis(e.target.value as QtySourceBasis)}
                  >
                    <option value="drawn">Drawn from plan</option>
                    <option value="site_verified">Site-verified</option>
                    <option value="assumed">Assumed / preliminary</option>
                    <option value="specialist">Specialist quote</option>
                  </select>
                </label>
              </div>

              {(mode === 'rect_area' || mode === 'volume') && (
                <div className={styles.fieldGrid}>
                  <label className={styles.field}>
                    Length (m)
                    <input
                      name="length_m"
                      inputMode="decimal"
                      value={lengthText}
                      onChange={(e) => setLengthText(e.target.value)}
                      placeholder="4.00"
                    />
                  </label>
                  <label className={styles.field}>
                    Width (m)
                    <input
                      name="width_m"
                      inputMode="decimal"
                      value={widthText}
                      onChange={(e) => setWidthText(e.target.value)}
                      placeholder="3.00"
                    />
                  </label>
                  {mode === 'volume' && (
                    <label className={styles.field}>
                      Depth / Height (m)
                      <input
                        name="depth_m"
                        inputMode="decimal"
                        value={depthText}
                        onChange={(e) => setDepthText(e.target.value)}
                      />
                    </label>
                  )}
                </div>
              )}

              {mode === 'direct' && (
                <label className={styles.field}>
                  Direct Measured Quantity ({unit})
                  <input
                    name="direct_qty"
                    inputMode="decimal"
                    value={directText}
                    onChange={(e) => setDirectText(e.target.value)}
                  />
                </label>
              )}

              <div className={styles.fieldGrid}>
                <label className={styles.field}>
                  Deductions ({unit})
                  <input
                    name="deduction_qty"
                    inputMode="decimal"
                    value={deductText}
                    onChange={(e) => setDeductText(e.target.value)}
                    placeholder="0.00"
                  />
                </label>
                <label className={styles.field}>
                  Repetition Count
                  <input
                    name="repeat_count"
                    inputMode="decimal"
                    value={repeatText}
                    onChange={(e) => setRepeatText(e.target.value)}
                  />
                </label>
              </div>

              <div className={styles.fieldGrid}>
                <label className={styles.field}>
                  Material specification
                  <select
                    name="material_spec_code"
                    value={matSpec}
                    onChange={(e) => setMatSpec(e.target.value)}
                  >
                    {detail.libraryMaterials.map((m) => (
                      <option key={m.id} value={m.material_code}>
                        {m.material_code} · {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  Verification status
                  <select
                    name="verification_state"
                    value={verState}
                    onChange={(e) =>
                      setVerState(e.target.value as 'verified' | 'unverified' | 'flagged')
                    }
                  >
                    <option value="verified">Verified</option>
                    <option value="unverified">Unverified</option>
                    <option value="flagged">Flagged for check</option>
                  </select>
                </label>
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.82rem',
                  color: '#5b5a52',
                }}
              >
                <input
                  type="checkbox"
                  name="deduction_already_excluded"
                  value="true"
                  checked={deductAlreadyExcluded}
                  onChange={(e) => setDeductAlreadyExcluded(e.target.checked)}
                />
                Openings already excluded from length/area (blocks double deduction — B10)
              </label>

              {/* Soft Green Formula Preview Box (Concept 01) */}
              <div className={liveCalc.valid ? qStyles.formulaBox : styles.statusErr}>
                <span>{liveCalc.valid ? liveCalc.formulaLabel : liveCalc.error}</span>
                {liveCalc.valid && (
                  <span className={qStyles.formulaResult}>
                    {formatUnitQty(liveCalc.netQty, unit)}
                  </span>
                )}
              </div>

              {canEdit && (
                <button
                  type="submit"
                  className={styles.btnPrimary}
                  style={{ width: '100%' }}
                  disabled={savePending || !liveCalc.valid}
                >
                  {savePending ? 'Saving…' : 'Save room measurement'}
                </button>
              )}
            </form>
          ) : (
            <p className={styles.kpiHint}>No work item initialized in this revision.</p>
          )}
        </section>
      </div>

      <div className={qStyles.designNote}>
        <span>
          <strong>TRACEABILITY NOTE:</strong> Each BOQ line links back to the rooms and drawing
          revision behind its quantity.
        </span>
        <span>Revision {revCode}</span>
      </div>
    </>
  );
}
