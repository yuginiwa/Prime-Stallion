'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useState } from 'react';
import type { QuantitiesDashboardDataset } from '@/lib/quantities/dal';
import { createQuantitySetAction, type QtyActionResult } from '../actions';
import styles from '@/app/estimates/estimates.module.css';

const initialResult: QtyActionResult = { ok: false, message: '' };

export function NewTakeoffClient({ dataset }: { dataset: QuantitiesDashboardDataset }) {
  const router = useRouter();
  const [sourceMode, setSourceMode] = useState<string>('pilot_silang');
  const [selectedCfId, setSelectedCfId] = useState<string>('');
  const [projectName, setProjectName] = useState('Silang Residence');
  const [projectCode, setProjectCode] = useState('PS-026');
  const [title, setTitle] = useState('Floor finishes — Silang Residence');

  const [state, action, pending] = useActionState(createQuantitySetAction, initialResult);

  useEffect(() => {
    if (state.ok && state.qtySetId) {
      router.push(`/quantities/${state.qtySetId}/takeoff`);
    }
  }, [state.ok, state.qtySetId, router]);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>New BOQ &amp; BOM Takeoff</h1>
          <p className={styles.pageSub}>
            Start from the Silang Residence Floor Finishes Pilot (pre-loaded with Concepts 01–04),
            an approved trade template, a linked project/quotation/estimate, or a structured CSV
            measurement import.
          </p>
        </div>
      </div>

      {state.message && (
        <div className={state.ok ? styles.statusOk : styles.statusErr} role="status">
          {state.message}
          {state.quarantinedErrors && state.quarantinedErrors.length > 0 && (
            <ul style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
              {state.quarantinedErrors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <form action={action} className={styles.panel} style={{ display: 'grid', gap: '16px' }}>
        <div className={styles.fieldGrid}>
          <label className={styles.field}>
            Start From
            <select
              name="source_mode"
              value={sourceMode}
              onChange={(e) => {
                const v = e.target.value;
                setSourceMode(v);
                if (v === 'pilot_silang') {
                  setProjectName('Silang Residence');
                  setProjectCode('PS-026');
                  setTitle('Floor finishes — Silang Residence');
                }
              }}
            >
              <option value="pilot_silang">
                Silang Residence Pilot (FIN-01 Floor Tiles · 36 m² · Concepts 01–04)
              </option>
              <option value="template">Approved Trade Template (Fresh Measurement Sheet)</option>
              <option value="preliminary">
                Preliminary Area / Selling Rate Reference Only (B01 — No Invented BOM)
              </option>
              <option value="csv_import">Structured CSV Room Measurement Import</option>
            </select>
          </label>

          <label className={styles.field}>
            Purpose
            <select name="purpose" defaultValue="material_planning">
              <option value="material_planning">Material planning &amp; purchasing</option>
              <option value="quotation_review">Quotation review &amp; allowance check</option>
              <option value="internal_budget">Internal cost budget build-up</option>
            </select>
          </label>

          <label className={styles.field}>
            Link to Existing Project (Optional — preserves established Project ID)
            <select
              name="cf_project_id"
              value={selectedCfId}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedCfId(id);
                const cf = dataset.cfProjects.find((p) => p.id === id);
                if (cf) {
                  setProjectName(cf.name);
                  setProjectCode(cf.code);
                  if (sourceMode !== 'pilot_silang') {
                    setTitle(`${cf.name} — Measured Takeoff`);
                  }
                }
              }}
            >
              <option value="">— Standalone / Pre-contract lead —</option>
              {dataset.cfProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            Link to Project Management Site (Optional)
            <select name="pm_project_id" defaultValue="">
              <option value="">— None —</option>
              {dataset.pmProjects.map((pm) => {
                const cf = dataset.cfProjects.find((p) => p.id === pm.cf_project_id);
                return (
                  <option key={pm.id} value={pm.id}>
                    {cf ? `${cf.code} · ${cf.name}` : pm.id}
                  </option>
                );
              })}
            </select>
          </label>

          <label className={styles.field}>
            Link to Quotation (Optional)
            <select name="source_quotation_id" defaultValue="">
              <option value="">— None —</option>
              {dataset.quotations.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.quotation_no} · {q.project_name}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            Link to Cost Estimator (Optional)
            <select name="source_estimate_id" defaultValue="">
              <option value="">— None —</option>
              {dataset.estimates.map((est) => (
                <option key={est.id} value={est.id}>
                  {est.estimate_no} · {est.project_name}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            Package Title
            <input
              name="title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Ground Floor Tile Finishes"
            />
          </label>

          <label className={styles.field}>
            Project Name
            <input
              name="project_name"
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
            />
          </label>

          <label className={styles.field}>
            Project Code
            <input
              name="project_code"
              required
              value={projectCode}
              onChange={(e) => setProjectCode(e.target.value)}
            />
          </label>

          <label className={styles.field}>
            Floor / Location Zone
            <input name="location_zone" defaultValue="Ground floor" />
          </label>

          <label className={styles.field}>
            Material Delivery Required Date
            <input name="need_date" type="date" defaultValue="2026-12-21" />
          </label>

          <label className={styles.field}>
            Contract Stage
            <select name="is_pre_contract" defaultValue="false">
              <option value="false">Signed project (purchase requests permitted)</option>
              <option value="true">Pre-contract / bidding draft (blocks purchase requests)</option>
            </select>
          </label>
        </div>

        {sourceMode !== 'pilot_silang' && (
          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              Trade Template
              <select name="template_code" defaultValue="TMPL-FIN-TILE">
                {dataset.templates.map((t) => (
                  <option key={t.id} value={t.template_code}>
                    {t.trade} · {t.title} ({t.work_unit})
                  </option>
                ))}
              </select>
            </label>
            {sourceMode === 'preliminary' && (
              <label className={styles.field}>
                Preliminary Area (m²) — B01 (zero invented material BOM)
                <input name="preliminary_area_qty" inputMode="decimal" defaultValue="100" />
              </label>
            )}
          </div>
        )}

        {sourceMode === 'csv_import' && (
          <label className={styles.field}>
            Structured Room CSV (Room, Length m, Width m, Deduct m², Drawing Ref — invalid rows are
            quarantined automatically)
            <textarea
              name="csv_import_text"
              rows={5}
              placeholder={'Room,Length,Width,Deduct,Drawing\nLiving area,6.00,4.00,0,A-03 Rev 01\nDining area,4.00,3.00,0,A-03 Rev 01'}
              style={{
                padding: '10px 12px',
                border: '1px solid #d6d4cb',
                borderRadius: '8px',
                fontFamily: 'monospace',
                fontSize: '0.84rem',
              }}
            />
          </label>
        )}

        <div className={styles.actions}>
          <button type="submit" className={styles.btnPrimary} disabled={pending}>
            {pending ? 'Creating Package…' : 'Create BOQ & BOM Package (R01) ›'}
          </button>
        </div>
      </form>
    </>
  );
}
