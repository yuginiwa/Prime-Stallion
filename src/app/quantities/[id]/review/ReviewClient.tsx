'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatPhp, type UserRole } from '@/domain/cashflow';
import {
  QTY_STATUS_LABELS,
  determineScopeChangeRouting,
  formatRevCode,
  pluralizePack,
} from '@/domain/quantities';
import type { QuantitySetDetailDataset } from '@/lib/quantities/dal';
import {
  createNextRevisionAction,
  transitionRevisionStatusAction,
  uploadQuantityFileAction,
  type QtyActionResult,
} from '../../actions';
import styles from '@/app/estimates/estimates.module.css';

const initialResult: QtyActionResult = { ok: false, message: '' };

export function ReviewClient({
  role,
  detail,
}: {
  role: UserRole;
  detail: QuantitySetDetailDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';
  const [showNewRev, setShowNewRev] = useState(false);
  const [showUpload, setShowUpload] = useState(false);

  const [statusState, statusAction, statusPending] = useActionState(
    transitionRevisionStatusAction,
    initialResult,
  );
  const [revState, revAction, revPending] = useActionState(
    createNextRevisionAction,
    initialResult,
  );
  const [upState, upAction, upPending] = useActionState(
    uploadQuantityFileAction,
    initialResult,
  );

  const revCode = formatRevCode(detail.activeRevision.revision_no);
  const prevRevCode = detail.previousRevision
    ? formatRevCode(detail.previousRevision.revision_no)
    : null;

  const routing = determineScopeChangeRouting({
    isPreContract: detail.set.is_pre_contract,
    previousStatus: detail.activeRevision.status,
    deltaSellingCents: detail.revisionDiff?.deltaSellingAmountCents ?? 0,
  });

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Revisions, Approvals &amp; Controlled Exports</h1>
          <p className={styles.pageSub}>
            {detail.set.ref_no} / {revCode} · {detail.set.project_name} ({detail.set.project_code})
            · Status: <strong>{QTY_STATUS_LABELS[detail.activeRevision.status]}</strong> · Hash{' '}
            <code>{detail.evaluation.contentHash}</code>
          </p>
        </div>
        <div className={styles.actions}>
          {canEdit && (
            <button
              type="button"
              className={styles.btnOutline}
              onClick={() => setShowNewRev((v) => !v)}
            >
              + Create {formatRevCode(detail.set.current_rev_no + 1)}
            </button>
          )}
          <a
            href={`/api/quantities/${detail.set.id}/export?type=client_boq_pdf&rev=${detail.activeRevision.revision_no}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnPrimary}
          >
            Export Client BOQ PDF
          </a>
        </div>
      </div>

      {statusState.message && (
        <div className={statusState.ok ? styles.statusOk : styles.statusErr} role="status">
          {statusState.message}
        </div>
      )}
      {revState.message && (
        <div className={revState.ok ? styles.statusOk : styles.statusErr} role="status">
          {revState.message}
        </div>
      )}
      {upState.message && (
        <div className={upState.ok ? styles.statusOk : styles.statusErr} role="status">
          {upState.message}
        </div>
      )}

      {/* Release Blockers / Readiness Check */}
      {!detail.evaluation.canRelease ? (
        <div className={styles.statusErr} role="status">
          <strong>Approval / Release Blocked:</strong>
          <ul style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
            {detail.evaluation.releaseBlockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className={styles.statusOk} role="status">
          All measurement checks, waste rules (B08), pack conversions (B09), and dated supplier
          rates (B12) pass validation. {routing.message}
        </div>
      )}

      {/* Revision History Tabs + Create Next Revision Form */}
      <section className={styles.panel} style={{ display: 'grid', gap: '12px' }}>
        <div className={styles.panelHead}>
          <h2>Revisions ({detail.revisions.length})</h2>
          <div className={styles.actions}>
            {detail.revisions.map((r) => (
              <Link
                key={r.id}
                href={`/quantities/${detail.set.id}/review?rev=${r.revision_no}`}
                className={
                  r.id === detail.activeRevision.id
                    ? `${styles.btnPrimary} ${styles.btnSmall}`
                    : `${styles.btnOutline} ${styles.btnSmall}`
                }
              >
                {formatRevCode(r.revision_no)} ({QTY_STATUS_LABELS[r.status]})
              </Link>
            ))}
          </div>
        </div>

        {showNewRev && canEdit && (
          <form
            action={revAction}
            style={{
              padding: '14px',
              borderRadius: '8px',
              background: '#f8f7f3',
              border: '1px solid #d6d4cb',
              display: 'grid',
              gap: '10px',
            }}
          >
            <input type="hidden" name="qty_set_id" value={detail.set.id} />
            <input type="hidden" name="source_revision_id" value={detail.activeRevision.id} />
            <strong>
              Clone {revCode} into {formatRevCode(detail.set.current_rev_no + 1)} (preserves{' '}
              {revCode} untouched — B13/B20)
            </strong>
            <label className={styles.field}>
              Reason for Revision / Drawing Change
              <input
                name="change_reason"
                required
                placeholder="e.g. Dining area revised from 4×3m to 4×3.5m per A-03 Rev 02"
              />
            </label>
            <div className={styles.actions}>
              <button type="submit" className={styles.btnPrimary} disabled={revPending}>
                {revPending ? 'Cloning…' : `Create ${formatRevCode(detail.set.current_rev_no + 1)}`}
              </button>
            </div>
          </form>
        )}

        {/* Approval Workflow Actions */}
        {canEdit && (
          <form action={statusAction} style={{ display: 'grid', gap: '10px' }}>
            <input type="hidden" name="qty_set_id" value={detail.set.id} />
            <input type="hidden" name="revision_id" value={detail.activeRevision.id} />
            <label className={styles.field}>
              Review / Approval Comment (Optional)
              <input
                name="review_notes"
                defaultValue={detail.activeRevision.review_notes}
                placeholder="e.g. Verified room measurements and supplier rates"
              />
            </label>
            <div className={styles.actions}>
              <button
                type="submit"
                name="next_status"
                value="in_review"
                className={styles.btnOutline}
                disabled={statusPending}
              >
                Submit for Review
              </button>
              <button
                type="submit"
                name="next_status"
                value="changes_requested"
                className={styles.btnOutline}
                disabled={statusPending}
              >
                Request Changes
              </button>
              {isAdmin && (
                <>
                  <button
                    type="submit"
                    name="next_status"
                    value="approved"
                    className={styles.btnOutline}
                    disabled={statusPending || !detail.evaluation.canRelease}
                  >
                    Approve {revCode}
                  </button>
                  <button
                    type="submit"
                    name="next_status"
                    value="released"
                    className={styles.btnPrimary}
                    disabled={statusPending || !detail.evaluation.canRelease}
                  >
                    Release {revCode} (Freeze)
                  </button>
                </>
              )}
            </div>
          </form>
        )}
      </section>

      {/* R01 vs R02 Revision Diff Table (B13 & B14!) */}
      {detail.revisionDiff && prevRevCode && (
        <section className={styles.panel} style={{ display: 'grid', gap: '12px' }}>
          <div className={styles.panelHead}>
            <h2>
              Revision Comparison: {prevRevCode} vs {revCode} (B13 / B14)
            </h2>
            <span className={`${styles.badge} ${styles.badgeBlue}`}>
              Incremental uncovered materials:{' '}
              {formatPhp(detail.revisionDiff.incrementalUncoveredMaterialCents, { wholeOnly: true })}
            </span>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Line / Material</th>
                  <th className={styles.num}>{prevRevCode}</th>
                  <th className={styles.num}>{revCode}</th>
                  <th className={styles.num}>Difference</th>
                </tr>
              </thead>
              <tbody>
                {detail.revisionDiff.workDiffs.map((w) => (
                  <tr key={w.workCode}>
                    <td>
                      <strong>
                        {w.workCode} · {w.title}
                      </strong>
                    </td>
                    <td className={styles.num}>
                      {w.r1Qty.toFixed(2)} {w.unit}
                    </td>
                    <td className={styles.num}>
                      {w.r2Qty.toFixed(2)} {w.unit}
                    </td>
                    <td className={styles.num}>
                      <strong>
                        {w.deltaQty >= 0 ? `+${w.deltaQty.toFixed(2)}` : w.deltaQty.toFixed(2)}{' '}
                        {w.unit}
                      </strong>
                    </td>
                  </tr>
                ))}
                {detail.revisionDiff.materialDiffs.map((m) => (
                  <tr key={m.materialCode}>
                    <td>
                      {m.materialCode} · {m.materialName}
                    </td>
                    <td className={styles.num}>{pluralizePack(m.r1Packs, m.packUnit)}</td>
                    <td className={styles.num}>{pluralizePack(m.r2Packs, m.packUnit)}</td>
                    <td className={styles.num}>
                      {m.deltaPacks === 0
                        ? 'No change'
                        : `${m.deltaPacks > 0 ? '+' : ''}${pluralizePack(m.deltaPacks, m.packUnit)}`}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td>
                    <strong>Direct cost (Internal)</strong>
                  </td>
                  <td className={styles.num}>
                    {formatPhp(detail.previousEvaluation?.totalDirectCostCents ?? 0, {
                      wholeOnly: true,
                    })}
                  </td>
                  <td className={styles.num}>
                    {formatPhp(detail.evaluation.totalDirectCostCents, { wholeOnly: true })}
                  </td>
                  <td className={styles.num}>
                    <strong>
                      {detail.revisionDiff.deltaDirectCostCents >= 0 ? '+' : ''}
                      {formatPhp(detail.revisionDiff.deltaDirectCostCents, { wholeOnly: true })}
                    </strong>
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Client BOQ Selling Amount</strong>
                  </td>
                  <td className={styles.num}>
                    {formatPhp(detail.previousEvaluation?.totalSellingAmountCents ?? 0, {
                      wholeOnly: true,
                    })}
                  </td>
                  <td className={styles.num}>
                    {formatPhp(detail.evaluation.totalSellingAmountCents, { wholeOnly: true })}
                  </td>
                  <td className={styles.num}>
                    <strong>
                      {detail.revisionDiff.deltaSellingAmountCents >= 0 ? '+' : ''}
                      {formatPhp(detail.revisionDiff.deltaSellingAmountCents, { wholeOnly: true })}
                    </strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Controlled Document Exports (B17 Audience Separation) */}
      <section className={styles.panel}>
        <h2>Controlled Document Exports ({revCode})</h2>
        <p className={styles.kpiHint}>
          Client BOQ exports are built from a strict client-safe field allowlist (no internal costs,
          supplier rates, or margins).
        </p>
        <div className={styles.actions} style={{ marginTop: '10px' }}>
          <a
            href={`/api/quantities/${detail.set.id}/export?type=client_boq_pdf&rev=${detail.activeRevision.revision_no}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnPrimary}
          >
            Client BOQ (A4 PDF)
          </a>
          <a
            href={`/api/quantities/${detail.set.id}/export?type=internal_boq_csv&rev=${detail.activeRevision.revision_no}`}
            className={styles.btnOutline}
          >
            Internal Cost BOQ (CSV)
          </a>
          <a
            href={`/api/quantities/${detail.set.id}/export?type=bom_csv&rev=${detail.activeRevision.revision_no}`}
            className={styles.btnOutline}
          >
            Consolidated BOM (CSV)
          </a>
          <a
            href={`/api/quantities/${detail.set.id}/export?type=purchase_request_pdf&rev=${detail.activeRevision.revision_no}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Purchase Request (A4 PDF)
          </a>
          <a
            href={`/api/quantities/${detail.set.id}/export?type=site_issue_csv&rev=${detail.activeRevision.revision_no}`}
            className={styles.btnOutline}
          >
            Site Issue List (CSV)
          </a>
        </div>
      </section>

      {/* Private Drawings & Supplier Quotes (B17) */}
      <section className={styles.panel} style={{ display: 'grid', gap: '12px' }}>
        <div className={styles.panelHead}>
          <h2>Private Drawings &amp; Supplier Quote Attachments ({detail.files.length})</h2>
          {canEdit && (
            <button
              type="button"
              className={`${styles.btnOutline} ${styles.btnSmall}`}
              onClick={() => setShowUpload((v) => !v)}
            >
              {showUpload ? 'Hide Upload' : '+ Upload Quote / Drawing'}
            </button>
          )}
        </div>

        {showUpload && canEdit && (
          <form action={upAction} style={{ display: 'grid', gap: '10px' }}>
            <input type="hidden" name="qty_set_id" value={detail.set.id} />
            <div className={styles.fieldGrid}>
              <label className={styles.field}>
                Document Kind
                <select name="file_kind" defaultValue="supplier_quote">
                  <option value="supplier_quote">Supplier quote (Internal private only)</option>
                  <option value="drawing">Source drawing / plan</option>
                  <option value="site_photo">Site verification photo</option>
                </select>
              </label>
              <label className={styles.field}>
                Document Title
                <input name="title" required placeholder="e.g. Tile Depot Quote SQ-2026-T01" />
              </label>
              <label className={styles.field}>
                File (PDF/Image, max 5 MB)
                <input
                  name="file"
                  type="file"
                  required
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                />
              </label>
            </div>
            <div className={styles.actions}>
              <button type="submit" className={styles.btnPrimary} disabled={upPending}>
                {upPending ? 'Uploading…' : 'Upload to Private Storage'}
              </button>
            </div>
          </form>
        )}

        {detail.files.length === 0 ? (
          <p className={styles.kpiHint}>No private supplier quotes or source drawings attached yet.</p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px' }}>
            {detail.files.map((f) => (
              <li key={f.id}>
                <strong>{f.title}</strong> ({f.file_kind.replace('_', ' ')}) —{' '}
                <a
                  href={`/api/quantities/files/${f.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#1d3b66', fontWeight: 700 }}
                >
                  Download ({f.file_name || 'file'}) ›
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
