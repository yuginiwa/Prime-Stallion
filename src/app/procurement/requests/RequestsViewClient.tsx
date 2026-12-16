'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useState, useTransition } from 'react';
import { formatPhp, formatShortDate, type UserRole } from '@/domain/cashflow';
import { detectPriorOrderTimingRisks } from '@/domain/procurement';
import { pluralizePack } from '@/domain/quantities';
import type { ProcurementDataset } from '@/lib/procurement/dal';
import {
  createProcurementRequestAction,
  createRfqForRequestAction,
  type ProcActionResult,
} from '../actions';
import styles from '@/app/estimates/estimates.module.css';
import qStyles from '@/app/quantities/quantities.module.css';

const initialResult: ProcActionResult = { ok: false, message: '' };

export function RequestsViewClient({
  role,
  dataset,
}: {
  role: UserRole;
  dataset: ProcurementDataset;
}) {
  const router = useRouter();
  const canEdit = role === 'admin' || role === 'encoder';
  const [selectedReqId, setSelectedReqId] = useState(dataset.requests[0]?.id ?? '');
  const [showNewForm, setShowNewForm] = useState(dataset.requests.length === 0);
  const [createMode, setCreateMode] = useState('pilot_silang');
  const [rfqMessage, setRfqMessage] = useState('');
  const [rfqPending, startRfqTransition] = useTransition();

  const [state, action, pending] = useActionState(createProcurementRequestAction, initialResult);

  const effectiveReqId = selectedReqId || state.requestId || dataset.requests[0]?.id || '';
  const activeReq =
    dataset.requests.find((r) => r.id === effectiveReqId) ?? dataset.requests[0] ?? null;
  const activeLines = activeReq
    ? dataset.requestLines.filter((l) => l.request_id === activeReq.id)
    : [];
  const linkedRfq = activeReq
    ? dataset.rfqs.find((rfq) => rfq.request_id === activeReq.id) ?? null
    : null;
  const timingRisks = activeReq
    ? detectPriorOrderTimingRisks(activeLines, activeReq.need_date)
    : [];

  return (
    <>
      {/* Concept 01 Header */}
      <div className={styles.pageHead}>
        <div>
          <h1>Review material request</h1>
          <p className={styles.pageSub}>
            {activeReq
              ? `${activeReq.project_code} / ${activeReq.project_name} • ${activeReq.location_zone} / ${activeReq.work_code}`
              : 'Import an approved BOM request, launch the Silang pilot, or log an urgent site need.'}
          </p>
        </div>
        <div className={styles.actions}>
          {canEdit && (
            <button
              type="button"
              className={styles.btnOutline}
              onClick={() => setShowNewForm((v) => !v)}
            >
              {showNewForm ? 'Hide New Request' : '+ New / Import Request'}
            </button>
          )}
          {activeReq && linkedRfq ? (
            <Link href={`/procurement/rfq/${linkedRfq.id}`} className={styles.btnPrimary}>
              Compare offers ›
            </Link>
          ) : activeReq && canEdit ? (
            <button
              type="button"
              className={styles.btnPrimary}
              disabled={rfqPending}
              onClick={() => {
                startRfqTransition(async () => {
                  const res = await createRfqForRequestAction(activeReq.id);
                  setRfqMessage(res.message);
                  if (res.ok && res.rfqId) router.push(`/procurement/rfq/${res.rfqId}`);
                });
              }}
            >
              {rfqPending ? 'Opening RFQ…' : 'Compare offers ›'}
            </button>
          ) : null}
        </div>
      </div>

      {state.message && (
        <div className={state.ok ? styles.statusOk : styles.statusErr} role="status">
          {state.message}
        </div>
      )}
      {rfqMessage && (
        <div className={styles.statusOk} role="status">
          {rfqMessage}
        </div>
      )}

      {/* New / Import Request Form */}
      {showNewForm && canEdit && (
        <form
          action={async (fd) => {
            await action(fd);
            setSelectedReqId('');
            setShowNewForm(false);
          }}
          className={styles.panel}
          style={{ display: 'grid', gap: '12px' }}
        >
          <h2>Create or Import Material Request</h2>
          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              Request Source
              <select
                name="mode"
                value={createMode}
                onChange={(e) => setCreateMode(e.target.value)}
              >
                <option value="pilot_silang">
                  Silang Residence Pilot (PR-2026-0042 + Supplier A/B/C Comparison — Concepts 01–04)
                </option>
                {dataset.bomRequests.length > 0 && (
                  <option value="from_bom">
                    Import from BOQ &amp; BOM Material Request (Idempotent — PR01)
                  </option>
                )}
                <option value="manual">Manual / Urgent Site Request</option>
              </select>
            </label>

            <label className={styles.field}>
              Link to Cash Flow Project (for clean Commitment &amp; Payable sync)
              <select name="cf_project_id" defaultValue="">
                <option value="">— Standalone / Sample Pilot —</option>
                {dataset.cfProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </select>
            </label>

            {createMode === 'from_bom' && (
              <label className={styles.field}>
                BOQ &amp; BOM Material Request
                <select name="source_bom_request_id">
                  {dataset.bomRequests.map((br) => (
                    <option key={br.id} value={br.id}>
                      {br.request_ref} · Need {br.need_date} ·{' '}
                      {formatPhp(br.total_estimated_cents, { wholeOnly: true })}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className={styles.field}>
              Needed on Site Date
              <input name="need_date" type="date" defaultValue="2026-12-21" />
            </label>
            <label className={styles.field}>
              Delivery Point
              <input name="delivery_point" defaultValue="Silang, Cavite / Ground floor" />
            </label>
          </div>

          {createMode === 'manual' && (
            <div className={styles.fieldGrid}>
              <label className={styles.field}>
                Project Code
                <input name="project_code" defaultValue="PS-026" />
              </label>
              <label className={styles.field}>
                Project Name
                <input name="project_name" defaultValue="Silang Residence" />
              </label>
              <label className={styles.field}>
                Material Code
                <input name="material_code" required placeholder="e.g. T-01" />
              </label>
              <label className={styles.field}>
                Material Name
                <input name="material_name" required placeholder="e.g. Floor tile" />
              </label>
              <label className={styles.field}>
                Quantity
                <input name="requested_packs" required inputMode="decimal" placeholder="20" />
              </label>
              <label className={styles.field}>
                Pack Unit
                <input name="pack_unit" defaultValue="box" />
              </label>
              <label className={styles.field}>
                Estimated Unit Price (₱)
                <input name="est_unit_php" inputMode="decimal" placeholder="960" />
              </label>
              <label className={styles.field}>
                Urgent / Unplanned Reason
                <input name="reason" placeholder="Explain site need or scope basis" />
              </label>
            </div>
          )}

          <div className={styles.actions}>
            <button type="submit" className={styles.btnPrimary} disabled={pending}>
              {pending ? 'Creating…' : 'Create Material Request'}
            </button>
          </div>
        </form>
      )}

      {/* Request Selector (if multiple) */}
      {dataset.requests.length > 1 && (
        <div className={styles.actions}>
          {dataset.requests.map((r) => (
            <button
              key={r.id}
              type="button"
              className={
                activeReq?.id === r.id
                  ? `${styles.btnPrimary} ${styles.btnSmall}`
                  : `${styles.btnOutline} ${styles.btnSmall}`
              }
              onClick={() => setSelectedReqId(r.id)}
            >
              {r.request_ref} · {r.project_code}
            </button>
          ))}
        </div>
      )}

      {/* Concept 01 Active Material Request Detail */}
      {activeReq && (
        <>
          <section className={styles.kpiGrid}>
            <article className={styles.panel}>
              <span className={styles.kpiLabel}>Request</span>
              <strong className={styles.kpiValue}>{activeReq.request_ref}</strong>
              <span className={styles.kpiHint}>
                {activeLines.length} material{activeLines.length === 1 ? '' : 's'} ·{' '}
                {activeReq.work_code}
              </span>
            </article>
            <article className={styles.panel}>
              <span className={styles.kpiLabel}>Needed on site</span>
              <strong className={styles.kpiValue}>
                {formatShortDate(activeReq.need_date)} {activeReq.need_date.slice(0, 4)}
              </strong>
              <span className={styles.kpiHint}>{activeReq.delivery_point}</span>
            </article>
            <article className={styles.panel}>
              <span className={styles.kpiLabel}>Already covered</span>
              <strong className={styles.kpiValue}>
                {formatPhp(activeReq.already_covered_cents, { wholeOnly: true })}
              </strong>
              <span className={styles.kpiHint}>On hand and on order</span>
            </article>
            <article className={`${styles.panel} ${styles.panelDark}`}>
              <span className={styles.kpiLabel}>Request estimate</span>
              <strong className={styles.kpiValue}>
                {formatPhp(activeReq.estimated_total_cents, { wholeOnly: true })}
              </strong>
              <span className={styles.kpiHint}>Before supplier selection</span>
            </article>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2>Quantity check</h2>
              {activeReq.source_qty_set_id ? (
                <Link
                  href={`/quantities/${activeReq.source_qty_set_id}/bom`}
                  style={{ fontWeight: 700, fontSize: '0.85rem', color: '#1d3b66' }}
                >
                  View BOM revision 0{activeReq.source_qty_revision_no ?? 1} ›
                </Link>
              ) : (
                <Link
                  href="/quantities"
                  style={{ fontWeight: 700, fontSize: '0.85rem', color: '#1d3b66' }}
                >
                  Open BOQ &amp; BOM ›
                </Link>
              )}
            </div>

            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Material</th>
                    <th className={styles.num}>Full need</th>
                    <th className={styles.num}>Stock</th>
                    <th className={styles.num}>Inbound</th>
                    <th className={styles.num}>Request</th>
                    <th className={styles.num}>Estimate</th>
                  </tr>
                </thead>
                <tbody>
                  {activeLines.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <strong>
                          {l.material_code} &nbsp; {l.material_name}
                        </strong>
                        {l.specification && (
                          <div className={styles.kpiHint}>{l.specification}</div>
                        )}
                      </td>
                      <td className={styles.num}>
                        {pluralizePack(l.full_need_packs, l.pack_unit)}
                      </td>
                      <td className={styles.num}>{pluralizePack(l.stock_packs, l.pack_unit)}</td>
                      <td className={styles.num}>{pluralizePack(l.inbound_packs, l.pack_unit)}</td>
                      <td className={styles.num}>
                        <strong>{pluralizePack(l.requested_packs, l.pack_unit)}</strong>
                      </td>
                      <td className={styles.num}>
                        <strong>{formatPhp(l.est_total_cents, { wholeOnly: true })}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Warm Amber Prior-Order Alert Banner (Concept 01 / PR02) */}
          {(activeReq.prior_order_note || timingRisks.length > 0) && (
            <div className={qStyles.timingBanner}>
              <div>
                <h3>
                  {timingRisks.length > 0
                    ? `Timing risk on ${timingRisks[0].delayedPacks} prior-order ${timingRisks[0].materialName} packs`
                    : 'Check the five boxes already on order'}
                </h3>
                <p>
                  {timingRisks.length > 0
                    ? timingRisks[0].warning
                    : activeReq.prior_order_note ||
                      'These boxes supply the same work package. If the date slips, flag the shortage and review the original order before buying a replacement.'}
                </p>
              </div>
              <Link href="/procurement" className={styles.btnOutline}>
                Open prior order ›
              </Link>
            </div>
          )}

          <div className={qStyles.designNote}>
            <span>
              <strong>SCOPE LINKAGE:</strong> Convert only the uncovered quantities. Keep stock,
              earlier orders, and request lines linked to the same task.
            </span>
            <span>{activeReq.request_ref}</span>
          </div>
        </>
      )}
    </>
  );
}
