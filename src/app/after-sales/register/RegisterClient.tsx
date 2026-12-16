'use client';

import { useActionState, useState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  createHandoverPackAction,
  createWarrantyComponentAction,
  type ClientCareActionState,
} from '@/lib/client-care/actions';
import type { ClientCareDataset } from '@/lib/client-care/dal';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: ClientCareActionState = { ok: false };

export function RegisterClient({
  role,
  dataset,
}: {
  role: UserRole;
  dataset: ClientCareDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [showPack, setShowPack] = useState(false);
  const [showComp, setShowComp] = useState(false);

  const [packState, packAction, packPending] = useActionState(createHandoverPackAction, INIT_STATE);
  const [compState, compAction, compPending] = useActionState(
    createWarrantyComponentAction,
    INIT_STATE,
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Turnover packs &amp; component warranty register</h1>
          <p className={styles.pageSub}>
            Versioned signed warranty terms by property, unit, and component (W01/W06). Leave
            unknown warranty dates blank so boundary or missing-document claims route to human
            review instead of automatic rejection.
          </p>
        </div>

        <div className={styles.actions}>
          <a
            href="/api/client-care/forms/turnover"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Blank Form 01 Turnover
          </a>
          <a
            href="/api/client-care/forms/warranty-register"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Blank Form 02 Property Record
          </a>
          <a href="/api/client-care/export?kind=register" className={styles.btnOutline}>
            CSV Register
          </a>
        </div>
      </div>

      {packState.error && <div className={styles.statusErr}>{packState.error}</div>}
      {packState.ok && <div className={styles.statusOk}>{packState.message}</div>}
      {compState.error && <div className={styles.statusErr}>{compState.error}</div>}
      {compState.ok && <div className={styles.statusOk}>{compState.message}</div>}

      {/* Handover Packs */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Turnover packs ({dataset.handoverPacks.length})</h2>
          {canEdit && (
            <button
              type="button"
              className={`${styles.btnPrimary} ${styles.btnSmall}`}
              onClick={() => setShowPack((v) => !v)}
            >
              {showPack ? 'Close' : '+ Activate Turnover Pack'}
            </button>
          )}
        </div>

        {showPack && canEdit && (
          <form
            action={async (fd) => {
              await packAction(fd);
              setShowPack(false);
            }}
            className={styles.formGrid}
            style={{ marginBottom: '16px', paddingBottom: '16px', borderBottom: '1px solid #d6d4cb' }}
          >
            <label className={styles.field}>
              <span className={styles.label}>Project code</span>
              <input name="project_code" className={styles.input} placeholder="e.g. PS-026" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Project name</span>
              <input name="project_name" className={styles.input} placeholder="Project name" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Unit label</span>
              <input name="unit_label" className={styles.input} defaultValue="Main Unit" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Walk-through date</span>
              <input type="date" name="walkthrough_date" className={styles.input} />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Actual handover date (optional)</span>
              <input type="date" name="handover_date" className={styles.input} />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Signed handover ref</span>
              <input name="signed_handover_ref" className={styles.input} placeholder="e.g. HO-2027-01" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Client / authorized contact</span>
              <input name="client_contact_name" className={styles.input} placeholder="Homeowner name" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Open punch item carried forward (C13)</span>
              <input name="open_punch_note" className={styles.input} placeholder="Optional unresolved punch item" />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={packPending}>
                {packPending ? 'Activating…' : 'Activate Turnover Pack'}
              </button>
            </div>
          </form>
        )}

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Pack Ref</th>
                <th>Project &amp; Unit</th>
                <th>Handover Date</th>
                <th>Client Contact</th>
                <th>Status</th>
                <th>Form 01 PDF</th>
              </tr>
            </thead>
            <tbody>
              {dataset.handoverPacks.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '20px', color: '#6b685d' }}>
                    No turnover packs activated yet.
                  </td>
                </tr>
              ) : (
                dataset.handoverPacks.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.pack_ref}</strong>
                    </td>
                    <td>
                      {p.project_code} · {p.project_name} ({p.unit_label})
                    </td>
                    <td>{p.handover_date ? formatShortDate(p.handover_date) : 'Not recorded'}</td>
                    <td>{p.client_contact_name || '—'}</td>
                    <td style={{ textTransform: 'capitalize' }}>{p.status.replace('_', ' ')}</td>
                    <td>
                      <a
                        href={`/api/client-care/forms/turnover?id=${p.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`${styles.btnOutline} ${styles.btnSmall}`}
                      >
                        Print 01 PDF
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Component Warranty Register */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Component warranty register ({dataset.components.length})</h2>
          {canEdit && (
            <button
              type="button"
              className={`${styles.btnPrimary} ${styles.btnSmall}`}
              onClick={() => setShowComp((v) => !v)}
            >
              {showComp ? 'Close' : '+ Add Component Term'}
            </button>
          )}
        </div>

        {showComp && canEdit && (
          <form
            action={async (fd) => {
              await compAction(fd);
              setShowComp(false);
            }}
            className={styles.formGrid}
            style={{ marginBottom: '16px', paddingBottom: '16px', borderBottom: '1px solid #d6d4cb' }}
          >
            <label className={styles.field}>
              <span className={styles.label}>Project code</span>
              <input name="project_code" className={styles.input} placeholder="e.g. PS-026" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Unit label</span>
              <input name="unit_label" className={styles.input} defaultValue="Main Unit" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Room / area</span>
              <input name="room_area" className={styles.input} placeholder="e.g. Ground-floor kitchen" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Component ID</span>
              <input name="component_code" className={styles.input} placeholder="e.g. CAB-K01" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Description / model</span>
              <input name="description_model" className={styles.input} placeholder="Modular sink cabinetry" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Installer / supplier</span>
              <input name="installer_supplier" className={styles.input} placeholder="Joinery subcon or vendor" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Signed document ref</span>
              <input name="source_doc_ref" className={styles.input} placeholder="e.g. WTY-2027-K01" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Source version</span>
              <input name="source_version" className={styles.input} defaultValue="v1" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Verified start date (leave blank if unknown)</span>
              <input type="date" name="verified_start_date" className={styles.input} />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Verified end date (leave blank if unknown)</span>
              <input type="date" name="verified_end_date" className={styles.input} />
            </label>
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Scope covered &amp; available remedy</span>
              <input name="covered_scope" className={styles.input} placeholder="Hardware alignment and workmanship under signed term" />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={compPending}>
                {compPending ? 'Saving…' : 'Save Component Record'}
              </button>
            </div>
          </form>
        )}

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Component &amp; Ver</th>
                <th>Property · Unit · Room</th>
                <th>Description &amp; Supplier</th>
                <th>Source Doc</th>
                <th>Verified Dates</th>
                <th>Form 02 PDF</th>
              </tr>
            </thead>
            <tbody>
              {dataset.components.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '20px', color: '#6b685d' }}>
                    No component warranty terms registered yet.
                  </td>
                </tr>
              ) : (
                dataset.components.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.component_code}</strong> ({c.source_version})
                    </td>
                    <td>
                      {c.project_code} · {c.unit_label}
                      <div style={{ fontSize: '0.75rem', color: '#6b685d' }}>{c.room_area}</div>
                    </td>
                    <td>
                      <strong>{c.description_model}</strong>
                      <div style={{ fontSize: '0.75rem', color: '#6b685d' }}>{c.installer_supplier}</div>
                    </td>
                    <td>{c.source_doc_ref || 'Pending doc review'}</td>
                    <td>
                      {c.verified_start_date ? formatShortDate(c.verified_start_date) : 'Unknown'} →{' '}
                      {c.verified_end_date ? formatShortDate(c.verified_end_date) : 'Unknown'}
                    </td>
                    <td>
                      <a
                        href={`/api/client-care/forms/warranty-register?id=${c.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`${styles.btnOutline} ${styles.btnSmall}`}
                      >
                        Print 02 PDF
                      </a>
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
