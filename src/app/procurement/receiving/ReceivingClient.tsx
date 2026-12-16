'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatPhp, formatShortDate, type UserRole } from '@/domain/cashflow';
import { evaluateGoodsReceiptLine } from '@/domain/procurement';
import { pluralizePack } from '@/domain/quantities';
import type { ProcurementDataset } from '@/lib/procurement/dal';
import { postGoodsReceiptAction, type ProcActionResult } from '../actions';
import styles from '@/app/estimates/estimates.module.css';
import pmStyles from '@/app/pm/pm.module.css';
import qStyles from '@/app/quantities/quantities.module.css';
import pStyles from '../procurement.module.css';

const initialResult: ProcActionResult = { ok: false, message: '' };

type LineDraft = {
  arrived: string;
  accepted: string;
  rejected: string;
  inspection: string;
  rejectionReason: string;
};

export function ReceivingClient({
  role,
  dataset,
  initialOrderId = '',
}: {
  role: UserRole;
  dataset: ProcurementDataset;
  initialOrderId?: string;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const receivableOrders = dataset.orders.filter((o) =>
    ['approved', 'issued', 'acknowledged'].includes(o.status),
  );

  const [selectedOrderId, setSelectedOrderId] = useState(
    receivableOrders.find((o) => o.id === initialOrderId)?.id ?? receivableOrders[0]?.id ?? '',
  );
  const activeOrder =
    receivableOrders.find((o) => o.id === selectedOrderId) ?? receivableOrders[0] ?? null;
  const activeLines = activeOrder
    ? dataset.orderLines.filter((l) => l.order_id === activeOrder.id)
    : [];

  const [drRef, setDrRef] = useState('DR-0216');
  const [deliveryPoint, setDeliveryPoint] = useState(
    activeOrder?.delivery_point || 'Silang · Ground floor',
  );
  const [receivedDate, setReceivedDate] = useState(dataset.todayIso);
  const [damagePhotos, setDamagePhotos] = useState('0');
  const [activeLineIdx, setActiveLineIdx] = useState(0);
  const [submissionKey, setSubmissionKey] = useState(() => crypto.randomUUID());

  const [drafts, setDrafts] = useState<Record<string, LineDraft>>(() => {
    const init: Record<string, LineDraft> = {};
    for (const l of dataset.orderLines) {
      const rem = Math.max(0, l.ordered_packs - l.cancelled_packs - (l.accepted_packs - l.returned_packs));
      init[l.id] = {
        arrived: String(rem),
        accepted: String(rem),
        rejected: '0',
        inspection: '0',
        rejectionReason: 'Damaged on arrival',
      };
    }
    return init;
  });

  const [state, action, pending] = useActionState(postGoodsReceiptAction, initialResult);

  function getDraft(lineId: string, fallbackRem: number): LineDraft {
    return (
      drafts[lineId] ?? {
        arrived: String(fallbackRem),
        accepted: String(fallbackRem),
        rejected: '0',
        inspection: '0',
        rejectionReason: 'Damaged on arrival',
      }
    );
  }

  function updateDraft(lineId: string, patch: Partial<LineDraft>, fallbackRem: number) {
    setDrafts((prev) => ({
      ...prev,
      [lineId]: { ...getDraft(lineId, fallbackRem), ...patch },
    }));
  }

  const lineEvaluations = activeLines.map((l) => {
    const rem = Math.max(0, l.ordered_packs - l.cancelled_packs - (l.accepted_packs - l.returned_packs));
    const d = getDraft(l.id, rem);
    const arrived = Number.parseFloat(d.arrived || '0') || 0;
    const accepted = Number.parseFloat(d.accepted || '0') || 0;
    const rejected = Number.parseFloat(d.rejected || '0') || 0;
    const inspection = Number.parseFloat(d.inspection || '0') || 0;
    const check = evaluateGoodsReceiptLine({
      orderedPacks: l.ordered_packs,
      cancelledPacks: l.cancelled_packs,
      priorNetAcceptedPacks: Math.max(0, l.accepted_packs - l.returned_packs),
      arrivedPacks: arrived,
      acceptedPacks: accepted,
      rejectedPacks: rejected,
      inspectionPacks: inspection,
      unitPriceCents: l.unit_price_cents,
    });
    return { line: l, draft: d, arrived, accepted, rejected, inspection, rem, check };
  });

  const focused = lineEvaluations[activeLineIdx] ?? lineEvaluations[0] ?? null;
  const allValid = lineEvaluations.length > 0 && lineEvaluations.every((e) => e.check.ok);
  const totalAcceptedValCents = lineEvaluations.reduce(
    (s, e) => s + e.check.acceptedValueCents,
    0,
  );
  const totalStillDue = lineEvaluations.reduce((s, e) => s + e.check.stillDuePacks, 0);

  return (
    <>
      {/* Concept 03 Header */}
      <div className={styles.pageHead}>
        <div>
          <h1>Receive on site</h1>
          <p className={styles.pageSub}>
            {activeOrder
              ? `${activeOrder.po_ref} / ${activeOrder.supplier_name} • ${formatShortDate(receivedDate)} ${receivedDate.slice(0, 4)} / ${activeOrder.project_name}`
              : 'Approve a purchase order first to begin mobile site receiving.'}
          </p>
        </div>
        {activeOrder && (
          <Link href={`/procurement/orders/${activeOrder.id}`} className={styles.btnOutline}>
            Open {activeOrder.po_ref} ›
          </Link>
        )}
      </div>

      {state.message && (
        <div className={state.ok ? styles.statusOk : styles.statusErr} role="status">
          {state.message}
        </div>
      )}

      {!activeOrder ? (
        <section className={styles.panel} style={{ textAlign: 'center', padding: '26px' }}>
          <p className={styles.kpiHint}>
            No approved or issued purchase orders waiting for delivery.{' '}
            <Link href="/procurement" style={{ color: '#1d3b66', fontWeight: 700 }}>
              Approve an order on the dashboard ›
            </Link>
          </p>
        </section>
      ) : (
        /* Concept 03 Mobile 3-Card Receiving Flow */
        <form
          action={async (fd) => {
            const payload = lineEvaluations.map((e) => ({
              orderLineId: e.line.id,
              arrivedPacks: e.arrived,
              acceptedPacks: e.accepted,
              rejectedPacks: e.rejected,
              inspectionPacks: e.inspection,
              rejectionReason: e.rejected > 0 ? e.draft.rejectionReason : '',
            }));
            fd.set('lines_json', JSON.stringify(payload));
            await action(fd);
            setSubmissionKey(crypto.randomUUID());
          }}
          className={pmStyles.diaryGrid}
        >
          <input type="hidden" name="order_id" value={activeOrder.id} />
          <input type="hidden" name="submission_key" value={submissionKey} />
          <input type="hidden" name="received_date" value={receivedDate} />

          {/* CARD 01: Check order */}
          <section className={pmStyles.phoneCard} aria-labelledby="rec-card-1">
            <div className={styles.panelHead}>
              <span className={styles.kpiHint}>01 / Check order</span>
              <strong style={{ color: '#1d3b66', fontSize: '0.8rem' }}>
                {activeOrder.project_code}
              </strong>
            </div>
            <h2 id="rec-card-1" style={{ margin: 0, fontSize: '1.2rem' }}>
              Delivery details
            </h2>

            <label className={styles.field}>
              Purchase order
              <select
                value={activeOrder.id}
                onChange={(e) => {
                  setSelectedOrderId(e.target.value);
                  setActiveLineIdx(0);
                }}
              >
                {receivableOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.po_ref} · {o.supplier_name}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              Supplier delivery receipt
              <input
                name="supplier_dr_ref"
                required
                value={drRef}
                onChange={(e) => setDrRef(e.target.value)}
                placeholder="DR-0216"
              />
            </label>

            <label className={styles.field}>
              Delivery point
              <input
                name="delivery_point"
                value={deliveryPoint}
                onChange={(e) => setDeliveryPoint(e.target.value)}
              />
            </label>

            <label className={styles.field}>
              Received date
              <input
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
              />
            </label>

            <div style={{ display: 'grid', gap: '4px', paddingTop: '6px', borderTop: '1px solid #eceae2', fontSize: '0.85rem' }}>
              <strong>Expected items</strong>
              {activeLines.map((l) => (
                <span key={l.id} className={styles.kpiHint}>
                  {pluralizePack(l.ordered_packs - l.cancelled_packs, l.pack_unit)} of{' '}
                  {l.material_name.toLowerCase()}
                </span>
              ))}
            </div>
          </section>

          {/* CARD 02: Verify line */}
          <section className={pmStyles.phoneCard} aria-labelledby="rec-card-2">
            <div className={styles.panelHead}>
              <span className={styles.kpiHint}>02 / Verify line</span>
              <strong style={{ color: '#1d3b66', fontSize: '0.8rem' }}>
                {activeOrder.project_code}
              </strong>
            </div>

            {activeLines.length > 1 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {activeLines.map((l, idx) => (
                  <button
                    key={l.id}
                    type="button"
                    className={
                      idx === activeLineIdx
                        ? `${styles.btnPrimary} ${styles.btnSmall}`
                        : `${styles.btnOutline} ${styles.btnSmall}`
                    }
                    onClick={() => setActiveLineIdx(idx)}
                  >
                    {l.material_code}
                  </button>
                ))}
              </div>
            )}

            {focused && (
              <>
                <h2 id="rec-card-2" style={{ margin: 0, fontSize: '1.2rem' }}>
                  {focused.line.material_code} &nbsp; {focused.line.material_name}
                </h2>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem' }}>
                  <span className={styles.kpiHint}>Ordered (Remaining open: {focused.rem})</span>
                  <strong>
                    {pluralizePack(focused.line.ordered_packs, focused.line.pack_unit)}
                  </strong>
                </div>

                <div className={styles.fieldGrid}>
                  <label className={styles.field}>
                    Arrived
                    <input
                      inputMode="decimal"
                      value={focused.draft.arrived}
                      onChange={(e) =>
                        updateDraft(focused.line.id, { arrived: e.target.value }, focused.rem)
                      }
                    />
                  </label>
                  <label className={styles.field}>
                    Accepted
                    <input
                      inputMode="decimal"
                      value={focused.draft.accepted}
                      onChange={(e) =>
                        updateDraft(focused.line.id, { accepted: e.target.value }, focused.rem)
                      }
                    />
                  </label>
                  <label className={styles.field}>
                    Rejected
                    <input
                      inputMode="decimal"
                      value={focused.draft.rejected}
                      onChange={(e) =>
                        updateDraft(focused.line.id, { rejected: e.target.value }, focused.rem)
                      }
                    />
                  </label>
                  <label className={styles.field}>
                    For inspection
                    <input
                      inputMode="decimal"
                      value={focused.draft.inspection}
                      onChange={(e) =>
                        updateDraft(focused.line.id, { inspection: e.target.value }, focused.rem)
                      }
                    />
                  </label>
                </div>

                <label className={styles.field}>
                  Reason for rejection
                  <select
                    value={focused.draft.rejectionReason}
                    onChange={(e) =>
                      updateDraft(focused.line.id, { rejectionReason: e.target.value }, focused.rem)
                    }
                  >
                    <option value="Damaged on arrival">Damaged on arrival</option>
                    <option value="Wrong specification / batch">Wrong specification / batch</option>
                    <option value="Wet / defective packaging">Wet / defective packaging</option>
                    <option value="Unauthorized over-delivery">Unauthorized over-delivery</option>
                  </select>
                </label>

                <label className={styles.field}>
                  Damage / DR Photos Attached Count
                  <input
                    name="damage_photo_count"
                    type="number"
                    min={0}
                    value={damagePhotos}
                    onChange={(e) => setDamagePhotos(e.target.value)}
                  />
                </label>

                {!focused.check.ok ? (
                  <div className={styles.statusErr}>{focused.check.error}</div>
                ) : (
                  <div>
                    <span className={`${styles.badge} ${focused.check.stillDuePacks > 0 ? styles.badgeAmber : styles.badgeGreen}`}>
                      {focused.check.stillDuePacks > 0
                        ? `${pluralizePack(focused.check.stillDuePacks, focused.line.pack_unit)} still due`
                        : 'Line complete'}
                    </span>
                  </div>
                )}
              </>
            )}
          </section>

          {/* CARD 03: Confirm & Post Receipt */}
          <section className={pmStyles.phoneCard} aria-labelledby="rec-card-3">
            <div className={styles.panelHead}>
              <span className={styles.kpiHint}>03 / Confirm</span>
              <strong style={{ color: '#1d3b66', fontSize: '0.8rem' }}>
                {activeOrder.project_code}
              </strong>
            </div>
            <h2 id="rec-card-3" style={{ margin: 0, fontSize: '1.2rem' }}>
              {totalStillDue > 0 ? 'Partial delivery' : 'Complete delivery'}
            </h2>

            <div style={{ display: 'grid', gap: '8px', fontSize: '0.88rem' }}>
              {lineEvaluations.map((e) => (
                <div
                  key={e.line.id}
                  style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '6px', borderBottom: '1px solid #eceae2' }}
                >
                  <span className={styles.kpiHint}>{e.line.material_name} accepted</span>
                  <strong>{pluralizePack(e.accepted, e.line.pack_unit)}</strong>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '4px' }}>
                <span className={styles.kpiHint}>Accepted value</span>
                <strong style={{ fontSize: '1.05rem' }}>
                  {formatPhp(totalAcceptedValCents, { wholeOnly: true })}
                </strong>
              </div>
            </div>

            {totalStillDue > 0 && (
              <div className={pStyles.followUpBox}>
                <strong>Follow up with {activeOrder.supplier_name}</strong>
                {lineEvaluations
                  .filter((e) => e.check.stillDuePacks > 0)
                  .map((e) => (
                    <span key={e.line.id}>
                      {e.check.missingFromDeliveryPacks > 0
                        ? `${e.check.missingFromDeliveryPacks} missing`
                        : ''}
                      {e.check.missingFromDeliveryPacks > 0 && e.check.replacementNeededPacks > 0
                        ? ' + '
                        : ''}
                      {e.check.replacementNeededPacks > 0
                        ? `${e.check.replacementNeededPacks} replacements`
                        : ''}
                      {' → '}
                      <strong>
                        {pluralizePack(e.check.stillDuePacks, e.line.pack_unit)} due
                      </strong>
                    </span>
                  ))}
              </div>
            )}

            {canEdit && (
              <button
                type="submit"
                className={styles.btnPrimary}
                style={{ width: '100%' }}
                disabled={pending || !allValid}
              >
                {pending ? 'Posting receipt…' : 'Post receipt'}
              </button>
            )}
            <span className={styles.kpiHint}>
              Mobile retry reuses the same submission key so stock is never posted twice (PR10).
            </span>
          </section>
        </form>
      )}

      <div className={qStyles.designNote}>
        <span>
          <strong>RECEIVING BOUNDARY:</strong> Only accepted goods enter usable stock. Receiving
          materials does not approve payment or earn installation progress.
        </span>
        <span>Mobile-ready</span>
      </div>
    </>
  );
}
