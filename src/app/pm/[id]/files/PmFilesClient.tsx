'use client';

import { useActionState, useState } from 'react';
import { type UserRole } from '@/domain/cashflow';
import { findOutdatedDrawingTasks } from '@/domain/pm';
import type { PmProjectDetailDataset } from '@/lib/pm/dal';
import { uploadPmDrawingAction, type PmActionResult } from '../../actions';
import styles from '@/app/estimates/estimates.module.css';

const initialResult: PmActionResult = { ok: false, message: '' };

export function PmFilesClient({
  role,
  detail,
}: {
  role: UserRole;
  detail: PmProjectDetailDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [showUpload, setShowUpload] = useState(false);
  const [showSuperseded, setShowSuperseded] = useState(false);

  const [upState, upAction, upPending] = useActionState(uploadPmDrawingAction, initialResult);

  const currentDrawings = detail.drawings.filter((d) => d.release_status === 'current');
  const supersededDrawings = detail.drawings.filter((d) => d.release_status === 'superseded');
  const outdatedTasks = findOutdatedDrawingTasks(detail.tasks, detail.drawings);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Controlled Drawings &amp; Files</h1>
          <p className={styles.pageSub}>
            {detail.cf.name} ({detail.cf.code}) · Private storage with short-lived signed downloads.
            Releasing a new revision supersedes older revisions of the same sheet automatically.
          </p>
        </div>
        {canEdit && (
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => setShowUpload((v) => !v)}
            >
              {showUpload ? 'Hide Upload Form' : '+ Release Drawing Revision'}
            </button>
          </div>
        )}
      </div>

      {upState.message && (
        <div className={upState.ok ? styles.statusOk : styles.statusErr} role="status">
          {upState.message}
        </div>
      )}

      {outdatedTasks.length > 0 && (
        <div className={styles.statusWarn} role="status">
          <strong>Outdated drawing reference alert (P15):</strong> The following open work packages
          still reference a superseded revision — verify site crew has switched to the current
          sheet:
          <ul style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
            {outdatedTasks.map((t) => (
              <li key={`${t.taskCode}-${t.sheetNo}`}>
                <strong>{t.taskCode}</strong> ({t.taskTitle}) references {t.sheetNo}{' '}
                <strong>{t.taskRev}</strong> — Current released revision is{' '}
                <strong>{t.currentRev}</strong>.
              </li>
            ))}
          </ul>
        </div>
      )}

      {showUpload && canEdit && (
        <form
          action={upAction}
          className={styles.panel}
          style={{ display: 'grid', gap: '12px' }}
        >
          <input type="hidden" name="pm_project_id" value={detail.pm.id} />
          <h2>Release Controlled Drawing / Site Document</h2>
          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              Discipline
              <select name="discipline" defaultValue="Architectural">
                <option value="Architectural">Architectural</option>
                <option value="Structural">Structural</option>
                <option value="Electrical">Electrical</option>
                <option value="Plumbing & Sanitary">Plumbing &amp; Sanitary</option>
                <option value="Mechanical / HVAC">Mechanical / HVAC</option>
                <option value="Site Photos / Permits">Site Photos / Permits</option>
              </select>
            </label>
            <label className={styles.field}>
              Sheet No.
              <input name="sheet_no" required placeholder="e.g. A-04" />
            </label>
            <label className={styles.field}>
              Title
              <input name="title" required placeholder="e.g. Ground Floor Partition & Masonry Plan" />
            </label>
            <label className={styles.field}>
              Revision Label
              <input name="revision_no" required defaultValue="Rev 01" placeholder="e.g. Rev 02" />
            </label>
            <label className={styles.field}>
              Attach File (PDF / JPEG / PNG / WebP, max 5 MB)
              <input
                name="file"
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
              />
            </label>
            <label className={styles.field}>
              Client Sharing Eligibility
              <select name="is_client_visible" defaultValue="false">
                <option value="false">Internal site team only</option>
                <option value="true">Approved for client summary / sharing</option>
              </select>
            </label>
          </div>
          <div className={styles.actions}>
            <button type="submit" className={styles.btnPrimary} disabled={upPending}>
              {upPending ? 'Releasing…' : 'Release as Current Revision'}
            </button>
          </div>
        </form>
      )}

      {/* Current Controlled Drawings */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Current For-Construction Drawings ({currentDrawings.length})</h2>
          {supersededDrawings.length > 0 && (
            <button
              type="button"
              className={`${styles.btnOutline} ${styles.btnSmall}`}
              onClick={() => setShowSuperseded((v) => !v)}
            >
              {showSuperseded
                ? 'Hide Superseded Revisions'
                : `Show Superseded (${supersededDrawings.length})`}
            </button>
          )}
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Sheet</th>
                <th>Discipline &amp; Title</th>
                <th>Revision</th>
                <th>Effective</th>
                <th>Audience</th>
                <th>File</th>
              </tr>
            </thead>
            <tbody>
              {currentDrawings.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '20px' }}>
                    No current drawings uploaded yet. Release a sheet revision above to begin
                    controlled revision tracking.
                  </td>
                </tr>
              ) : (
                currentDrawings.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.sheet_no}</strong>
                    </td>
                    <td>
                      <div style={{ fontWeight: 700 }}>{d.title}</div>
                      <div className={styles.kpiHint}>{d.discipline}</div>
                    </td>
                    <td>
                      <span className={`${styles.badge} ${styles.badgeGreen}`}>
                        {d.revision_no} · Current
                      </span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{d.effective_date}</td>
                    <td>
                      <span
                        className={`${styles.badge} ${
                          d.is_client_visible ? styles.badgeBlue : styles.badgeGray
                        }`}
                      >
                        {d.is_client_visible ? 'Client-safe' : 'Internal only'}
                      </span>
                    </td>
                    <td>
                      {d.storage_path ? (
                        <a
                          href={`/api/pm/files/${d.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${styles.btnOutline} ${styles.btnSmall}`}
                        >
                          Download {d.file_name ? `(${d.file_name.slice(0, 20)})` : 'file'} ›
                        </a>
                      ) : (
                        <span className={styles.kpiHint}>Metadata only</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showSuperseded && supersededDrawings.length > 0 && (
        <section className={styles.panel}>
          <h2>Superseded Archive ({supersededDrawings.length}) — Do Not Build From</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Sheet</th>
                  <th>Title</th>
                  <th>Revision</th>
                  <th>Effective</th>
                  <th>File</th>
                </tr>
              </thead>
              <tbody>
                {supersededDrawings.map((d) => (
                  <tr key={d.id}>
                    <td>{d.sheet_no}</td>
                    <td>{d.title}</td>
                    <td>
                      <span className={`${styles.badge} ${styles.badgeRed}`}>
                        {d.revision_no} · Superseded
                      </span>
                    </td>
                    <td>{d.effective_date}</td>
                    <td>
                      {d.storage_path ? (
                        <a
                          href={`/api/pm/files/${d.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${styles.btnOutline} ${styles.btnSmall}`}
                        >
                          Archive copy
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
