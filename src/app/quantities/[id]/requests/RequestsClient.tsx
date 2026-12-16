'use client';

import { useActionState, useState, useTransition } from 'react';
import { formatPhp, formatShortDate, type UserRole } from '@/domain/cashflow';
import { formatRevCode, pluralizePack } from '@/domain/quantities';
import type { QuantitySetDetailDataset } from '@/lib/quantities/dal';
import {
  createMaterialRequestAction,
  receiveInboundToStockAction,
  upsertSupplySnapshotAction,
  type QtyActionResult,
} from '../../actions';
import styles from '@/app/estimates/estimates.module.css';
import qStyles from '../../quantities.module.css';

const initialResult: QtyActionResult = { ok: false, message: '' };

export function RequestsClient({
  role,
  detail,
}: {
  role: UserRole;
  detail: QuantitySetDetailDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [submissionKey, setSubmissionKey] = useState(() => crypto.randomUUID());
  const [receiveMsg, setReceiveMsg] = useState('');
  const [receivePending, startReceiveTransition] = useTransition();

  const [reqState, reqAction, reqPending] = useActionState(
    createMaterialRequestAction,
    initialResult,
  );
  const [snapState, snapAction, snapPending] = useActionState(
    upsertSupplySnapshotAction,
    initialResult,
  );

  const revCode = formatRevCode(detail.activeRevision.revision_no);
  const workCode = detail.evaluation.workItems[0]?.workItem.work_code ?? 'FIN-01';
  const needDate = detail.activeRevision.need_date || detail.todayIso;
  const deliveryLocation =
    detail.activeRevision.delivery_location ||
    `${detail.set.project_name} · ${detail.set.location_zone}`;

  const editingLine = detail.netting.lines.find((l) => l.materialCode === editingCode) ?? null;

  return (
    <>
      {/* Concept 04 Header with atomic Save Draft & Submit for Review actions */}
      <div className={styles.pageHead}>
        <div>
          <h1>Prepare material request</h1>
          <p className={styles.pageSub}>
            {detail.set.project_name} / {detail.set.project_code} / {detail.set.location_zone} •{' '}
            {workCode} / {revCode}
          </p>
        </div>

        {canEdit && (
          <form
            action={async (fd) => {
              await reqAction(fd);
              setSubmissionKey(crypto.randomUUID());
            }}
            className={styles.actions}
          >
            <input type="hidden" name="qty_set_id" value={detail.set.id} />
            <input type="hidden" name="revision_id" value={detail.activeRevision.id} />
            <input type="hidden" name="submission_key" value={submissionKey} />
            <input type="hidden" name="need_date" value={needDate} />
            <input type="hidden" name="delivery_location" value={deliveryLocation} />
            <button
              type="submit"
              name="submit_for_review"
              value="false"
              className={styles.btnOutline}
              disabled={reqPending || detail.set.is_pre_contract}
            >
              Save draft
            </button>
            <button
              type="submit"
              name="submit_for_review"
              value="true"
              className={styles.btnPrimary}
              disabled={reqPending || detail.set.is_pre_contract}
            >
              {reqPending ? 'Submitting…' : 'Submit for review'}
            </button>
          </form>
        )}
      </div>

      {detail.set.is_pre_contract && (
        <div className={styles.statusWarn} role="status">
          <strong>Pre-contract bidding draft:</strong> Purchase requests are disabled until this
          package is linked to an authorized signed project.
        </div>
      )}
      {detail.netting.stockCheckRequired && (
        <div className={styles.statusErr} role="status">
          <strong>Stock check required:</strong> One or more supply snapshots are marked stale.
          Verify current site stock below before submitting a purchase request.
        </div>
      )}
      {reqState.message && (
        <div className={reqState.ok ? styles.statusOk : styles.statusErr} role="status">
          {reqState.message}
        </div>
      )}
      {snapState.message && (
        <div className={snapState.ok ? styles.statusOk : styles.statusErr} role="status">
          {snapState.message}
        </div>
      )}
      {receiveMsg && (
        <div className={styles.statusOk} role="status">
          {receiveMsg}
        </div>
      )}

      {/* Concept 04 4 KPI Cards */}
      <section className={styles.kpiGrid}>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Full material cost</span>
          <strong className={styles.kpiValue}>
            {formatPhp(detail.netting.fullMaterialCostCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>All required packs</span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Supply already covered</span>
          <strong className={styles.kpiValue}>
            {formatPhp(detail.netting.supplyCoveredCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>Stock and confirmed orders</span>
        </article>

        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>New purchase need</span>
          <strong className={styles.kpiValue}>
            {formatPhp(detail.netting.newPurchaseNeedCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>At current library rates</span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Delivery required</span>
          <strong className={styles.kpiValue}>
            {formatShortDate(needDate)} {needDate.slice(0, 4)}
          </strong>
          <span className={styles.kpiHint}>{deliveryLocation}</span>
        </article>
      </section>

      {/* Concept 04 Main Table: Order only the uncovered balance */}
      <section className={styles.panel} style={{ display: 'grid', gap: '14px' }}>
        <div className={styles.panelHead}>
          <h2>Order only the uncovered balance</h2>
          <span className={`${styles.badge} ${styles.badgeAmber}`}>Draft · No PO issued</span>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Material</th>
                <th className={styles.num}>Full need</th>
                <th className={styles.num}>Stock</th>
                <th className={styles.num}>On time</th>
                <th className={styles.num}>Request</th>
                <th className={styles.num}>Estimated cost</th>
                {canEdit && <th>Supply check</th>}
              </tr>
            </thead>
            <tbody>
              {detail.netting.lines.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 7 : 6} style={{ textAlign: 'center', padding: '20px' }}>
                    No BOM material requirements in this revision.
                  </td>
                </tr>
              ) : (
                detail.netting.lines.map((l) => (
                  <tr key={`${l.materialCode}-${l.batchGroup}`}>
                    <td>
                      <strong>{l.materialName}</strong>
                      <div className={styles.kpiHint}>
                        {l.materialCode}
                        {l.netIssuedPacks > 0 ? ` · ${l.netIssuedPacks} already issued` : ''}
                        {l.priorOpenRequestPacks > 0
                          ? ` · ${l.priorOpenRequestPacks} in open request`
                          : ''}
                        {l.lateInboundPacks > 0
                          ? ` · ${pluralizePack(l.lateInboundPacks, l.packUnit)} arriving late (${l.inboundExpectedDate})`
                          : ''}
                      </div>
                    </td>
                    <td className={styles.num}>{pluralizePack(l.fullNeedPacks, l.packUnit)}</td>
                    <td className={styles.num}>
                      {pluralizePack(l.availableStockPacks, l.packUnit)}
                    </td>
                    <td className={styles.num}>
                      {pluralizePack(l.onTimeInboundPacks, l.packUnit)}
                    </td>
                    <td className={styles.num}>
                      <strong>{pluralizePack(l.requestPacks, l.packUnit)}</strong>
                    </td>
                    <td className={styles.num}>
                      <strong>
                        {formatPhp(l.estimatedRequestCostCents, { wholeOnly: true })}
                      </strong>
                    </td>
                    {canEdit && (
                      <td>
                        <div className={styles.actions}>
                          <button
                            type="button"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            onClick={() => setEditingCode(l.materialCode)}
                          >
                            Edit supply
                          </button>
                          {l.onTimeInboundPacks + l.lateInboundPacks > 0 && (
                            <button
                              type="button"
                              className={`${styles.btnOutline} ${styles.btnSmall}`}
                              disabled={receivePending}
                              onClick={() => {
                                startReceiveTransition(async () => {
                                  const res = await receiveInboundToStockAction(
                                    detail.set.id,
                                    l.materialCode,
                                    l.batchGroup,
                                    l.onTimeInboundPacks + l.lateInboundPacks,
                                  );
                                  setReceiveMsg(res.message);
                                });
                              }}
                            >
                              Receive inbound
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Concept 04 Warm Amber Timing Gap Alert Card (B06!) */}
      {detail.netting.timingGaps.length > 0 ? (
        detail.netting.timingGaps.map((gap) => (
          <div key={gap.materialCode} className={qStyles.timingBanner} role="status">
            <div>
              <h3>
                What if the {gap.latePacks} {gap.materialName.toLowerCase()} packs arrive late?
              </h3>
              <p>{gap.warning}</p>
            </div>
            <button
              type="button"
              className={styles.btnOutline}
              onClick={() => setEditingCode(gap.materialCode)}
            >
              Review delivery ›
            </button>
          </div>
        ))
      ) : (
        detail.netting.lines.some((l) => l.onTimeInboundPacks > 0) && (
          <div className={qStyles.timingBanner}>
            <div>
              <h3>What if confirmed inbound deliveries arrive late?</h3>
              <p>
                Confirmed inbound orders are currently scheduled on or before{' '}
                <strong>{needDate}</strong>. If a supplier slips past the cutoff, edit its expected
                delivery date to see the uncovered timing gap before releasing a replacement order.
              </p>
            </div>
            <button
              type="button"
              className={styles.btnOutline}
              onClick={() => {
                const firstInbound = detail.netting.lines.find((l) => l.onTimeInboundPacks > 0);
                if (firstInbound) setEditingCode(firstInbound.materialCode);
              }}
            >
              Review delivery ›
            </button>
          </div>
        )
      )}

      {/* Inline Supply Snapshot Editor (Stock, Inbound, Expected Date B06, Issues & Returns) */}
      {editingLine && canEdit && (
        <form
          action={async (fd) => {
            await snapAction(fd);
            setEditingCode(null);
          }}
          className={styles.panel}
          style={{ display: 'grid', gap: '12px' }}
        >
          <input type="hidden" name="qty_set_id" value={detail.set.id} />
          <input type="hidden" name="material_code" value={editingLine.materialCode} />
          <input type="hidden" name="batch_group" value={editingLine.batchGroup} />
          <h2>
            Update Supply Snapshot · {editingLine.materialCode} ({editingLine.materialName})
          </h2>
          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              Available Site Stock ({editingLine.packUnit}s)
              <input
                name="available_stock_packs"
                inputMode="decimal"
                defaultValue={String(editingLine.availableStockPacks)}
              />
            </label>
            <label className={styles.field}>
              Confirmed Inbound Order ({editingLine.packUnit}s)
              <input
                name="confirmed_inbound_packs"
                inputMode="decimal"
                defaultValue={String(
                  editingLine.onTimeInboundPacks + editingLine.lateInboundPacks,
                )}
              />
            </label>
            <label className={styles.field}>
              Inbound Expected Delivery Date (Cutoff: {needDate})
              <input
                name="inbound_expected_date"
                type="date"
                defaultValue={editingLine.inboundExpectedDate ?? ''}
              />
            </label>
            <label className={styles.field}>
              Inbound PO Reference
              <input name="inbound_po_ref" defaultValue={editingLine.inboundPoRef} />
            </label>
            <label className={styles.field}>
              Already Issued to Scope ({editingLine.packUnit}s)
              <input
                name="prior_issued_packs"
                inputMode="decimal"
                defaultValue={String(editingLine.netIssuedPacks)}
              />
            </label>
            <label className={styles.field}>
              Stock Verification State
              <select
                name="snapshot_is_stale"
                defaultValue={editingLine.stockCheckRequired ? 'true' : 'false'}
              >
                <option value="false">Verified current snapshot</option>
                <option value="true">Outdated — require stock check before request</option>
              </select>
            </label>
          </div>
          <div className={styles.actions}>
            <button type="submit" className={styles.btnPrimary} disabled={snapPending}>
              {snapPending ? 'Saving…' : 'Save Supply Snapshot'}
            </button>
            <button
              type="button"
              className={styles.btnOutline}
              onClick={() => setEditingCode(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Logged Purchase Request Proposals */}
      {detail.requests.length > 0 && (
        <section className={styles.panel}>
          <h2>Material Purchase Requests ({detail.requests.length})</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Request Ref</th>
                  <th>Delivery Required</th>
                  <th>Lines</th>
                  <th className={styles.num}>Estimated Spend</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {detail.requests.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.request_ref}</strong>
                      {r.timing_gap_notes && (
                        <div className={styles.kpiHint}>{r.timing_gap_notes}</div>
                      )}
                    </td>
                    <td>{r.need_date}</td>
                    <td>
                      {r.lines_snapshot
                        .map((ln) => `${ln.materialCode}: ${pluralizePack(ln.requestPacks, ln.packUnit)}`)
                        .join(', ')}
                    </td>
                    <td className={styles.num}>
                      <strong>{formatPhp(r.total_estimated_cents, { wholeOnly: true })}</strong>
                    </td>
                    <td>
                      <span
                        className={`${styles.badge} ${
                          r.status === 'approved' || r.status === 'converted_to_po'
                            ? styles.badgeGreen
                            : styles.badgeAmber
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className={qStyles.designNote}>
        <span>
          <strong>PROCUREMENT BOUNDARY:</strong> Submitting a request sends it to procurement for
          review. No payment or work accomplishment is posted.
        </span>
        <span>Revision {revCode}</span>
      </div>
    </>
  );
}
