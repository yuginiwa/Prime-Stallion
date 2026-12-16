'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useState } from 'react';
import { formatPhp, formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  compareSupplierOffers,
  type ProcOfferRow,
  type ProcOrderRow,
  type ProcRequestRow,
  type ProcRfqRow,
} from '@/domain/procurement';
import {
  addSupplierOfferAction,
  createPoFromOfferAction,
  type ProcActionResult,
} from '../../actions';
import styles from '@/app/estimates/estimates.module.css';
import qStyles from '@/app/quantities/quantities.module.css';
import pStyles from '../../procurement.module.css';

const initialResult: ProcActionResult = { ok: false, message: '' };

export function RfqCompareClient({
  role,
  rfq,
  request,
  offers,
  existingOrder,
  todayIso,
}: {
  role: UserRole;
  rfq: ProcRfqRow;
  request: ProcRequestRow;
  offers: ProcOfferRow[];
  existingOrder: ProcOrderRow | null;
  todayIso: string;
}) {
  const router = useRouter();
  const canEdit = role === 'admin' || role === 'encoder';
  const [showAddOffer, setShowAddOffer] = useState(false);

  const comparison = compareSupplierOffers({
    offers,
    needDateIso: rfq.need_date,
    estimateBasisCents: request.estimated_total_cents,
    availableBudgetCents: rfq.available_budget_cents,
    todayIso,
  });

  const [selectedOfferId, setSelectedOfferId] = useState(
    comparison.recommended?.offer.id ?? offers[0]?.id ?? '',
  );
  const [reason, setReason] = useState(
    rfq.recommendation_reason ||
      (comparison.recommended && comparison.runnerUp
        ? `${comparison.recommended.offer.supplier_name} arrives on time and costs ${formatPhp(comparison.savingsVsRunnerUpCents, { wholeOnly: true })} less than ${comparison.runnerUp.offer.supplier_name} after freight.`
        : 'Lowest delivered offer arriving within required site date.'),
  );

  const [addState, addAction, addPending] = useActionState(addSupplierOfferAction, initialResult);
  const [poState, poAction, poPending] = useActionState(createPoFromOfferAction, initialResult);

  useEffect(() => {
    if (poState.ok && poState.orderId) {
      router.push(`/procurement/orders/${poState.orderId}`);
    }
  }, [poState.ok, poState.orderId, router]);

  return (
    <>
      {/* Concept 02 Header */}
      <div className={styles.pageHead}>
        <div>
          <h1>Compare supplier offers</h1>
          <p className={styles.pageSub}>
            {rfq.rfq_ref} / {request.project_name} • Required by{' '}
            {formatShortDate(rfq.need_date)} {rfq.need_date.slice(0, 4)}
          </p>
        </div>
        <div className={styles.actions}>
          {canEdit && (
            <button
              type="button"
              className={styles.btnOutline}
              onClick={() => setShowAddOffer((v) => !v)}
            >
              {showAddOffer ? 'Hide Quote Form' : '+ Log Supplier Offer'}
            </button>
          )}
          {existingOrder ? (
            <Link href={`/procurement/orders/${existingOrder.id}`} className={styles.btnPrimary}>
              Open {existingOrder.po_ref} ›
            </Link>
          ) : (
            canEdit &&
            comparison.hasQualifyingOffer && (
              <form action={poAction}>
                <input type="hidden" name="rfq_id" value={rfq.id} />
                <input
                  type="hidden"
                  name="offer_id"
                  value={selectedOfferId || comparison.recommended?.offer.id || ''}
                />
                <input type="hidden" name="recommendation_reason" value={reason} />
                <button type="submit" className={styles.btnPrimary} disabled={poPending}>
                  {poPending ? 'Drafting PO…' : 'Request approval'}
                </button>
              </form>
            )
          )}
        </div>
      </div>

      {addState.message && (
        <div className={addState.ok ? styles.statusOk : styles.statusErr} role="status">
          {addState.message}
        </div>
      )}
      {poState.message && (
        <div className={poState.ok ? styles.statusOk : styles.statusErr} role="status">
          {poState.message}
        </div>
      )}

      {!comparison.hasQualifyingOffer && (
        <div className={pStyles.holdBanner} role="status">
          <h3>No supplier offer qualifies for delivery by {rfq.need_date} (PR04 / PR05)</h3>
          <p>
            All current offers are either late, expired, incomplete, or non-compliant. Request
            revised supplier availability or adjust the delivery plan before authorizing an order.
          </p>
        </div>
      )}

      {/* Concept 02 3-Column Comparable Supplier Cards */}
      <section className={pStyles.offerGrid}>
        {comparison.evaluatedOffers.map((ev) => {
          const isWinner = ev.rank === 1;
          const badgeCls = isWinner
            ? styles.badgeGreen
            : ev.qualification === 'eligible'
              ? styles.badgeBlue
              : styles.badgeRed;

          return (
            <article
              key={ev.offer.id}
              className={`${pStyles.offerCard} ${isWinner ? pStyles.offerCardWinner : ''}`}
              onClick={() => {
                if (ev.qualification === 'eligible') setSelectedOfferId(ev.offer.id);
              }}
              style={{ cursor: ev.qualification === 'eligible' ? 'pointer' : 'default' }}
            >
              <div className={styles.panelHead}>
                <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{ev.offer.supplier_name}</h2>
                <span className={`${styles.badge} ${badgeCls}`}>{ev.qualificationLabel}</span>
              </div>

              <div>
                <div className={pStyles.offerPrice}>
                  {ev.qualification === 'incomplete'
                    ? 'Incomplete'
                    : formatPhp(ev.deliveredTotalCents, { wholeOnly: true })}
                </div>
                <div className={styles.kpiHint}>Total delivered price</div>
              </div>

              <div className={pStyles.offerMetaRow}>
                <span className={styles.kpiHint}>Goods + freight</span>
                <strong>
                  {formatPhp(ev.offer.goods_subtotal_cents, { wholeOnly: true })}{' '}
                  {ev.offer.freight_included
                    ? '· Included'
                    : `+ ${formatPhp(ev.offer.freight_cents, { wholeOnly: true })}`}
                </strong>
              </div>

              <div className={pStyles.offerMetaRow}>
                <span className={styles.kpiHint}>Promised date</span>
                <strong>
                  {ev.offer.promised_arrival
                    ? `${formatShortDate(ev.offer.promised_arrival)} ${ev.offer.promised_arrival.slice(0, 4)}`
                    : 'Not confirmed'}
                </strong>
              </div>

              {ev.offer.quote_ref && (
                <div className={styles.kpiHint}>Ref: {ev.offer.quote_ref}</div>
              )}
            </article>
          );
        })}
      </section>

      {/* Concept 02 Bottom Recommendation Card */}
      {comparison.recommended && (
        <section className={styles.panel} style={{ display: 'grid', gap: '14px' }}>
          <div className={styles.panelHead}>
            <h2>Recommendation for review</h2>
            <span className={`${styles.badge} ${styles.badgeAmber}`}>
              {existingOrder ? `PO ${existingOrder.po_ref} (${existingOrder.status})` : 'Approval pending'}
            </span>
          </div>

          <p style={{ margin: 0, fontSize: '0.94rem' }}>{reason}</p>
          <p className={styles.kpiHint} style={{ margin: 0 }}>
            Compare the offer with the remaining project budget before authorizing the purchase. A
            recommendation cannot issue an order automatically.
          </p>

          <div className={pStyles.recStrip}>
            <div className={pStyles.recCell}>
              <span className={styles.kpiHint}>Estimate</span>
              <span className={pStyles.recVal}>
                {formatPhp(comparison.estimateBasisCents, { wholeOnly: true })}
              </span>
            </div>
            <div className={pStyles.recCell}>
              <span className={styles.kpiHint}>Recommended offer</span>
              <span className={pStyles.recVal}>
                {formatPhp(comparison.recommended.deliveredTotalCents, { wholeOnly: true })}
              </span>
            </div>
            <div className={pStyles.recCell}>
              <span className={styles.kpiHint}>Difference</span>
              <span
                className={pStyles.recVal}
                style={{
                  color: comparison.estimateVarianceCents > 0 ? '#8a5612' : '#146c43',
                }}
              >
                {comparison.estimateVarianceCents >= 0 ? '+' : ''}
                {formatPhp(comparison.estimateVarianceCents, { wholeOnly: true })} ·{' '}
                {Math.abs(comparison.estimateVariancePct).toFixed(2)}%
              </span>
            </div>
            <div className={pStyles.recCell}>
              <span className={styles.kpiHint}>Order status</span>
              <span className={pStyles.recVal}>
                {existingOrder ? existingOrder.status.replace('_', ' ') : 'Not issued'}
              </span>
            </div>
          </div>

          {canEdit && !existingOrder && (
            <label className={styles.field}>
              Buyer Recommendation Note (recorded on award)
              <input value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
          )}
        </section>
      )}

      {/* Optional Add Supplier Quote Form */}
      {showAddOffer && canEdit && (
        <form action={addAction} className={styles.panel} style={{ display: 'grid', gap: '12px' }}>
          <input type="hidden" name="rfq_id" value={rfq.id} />
          <h2>Log Comparable Supplier Offer</h2>
          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              Supplier Name
              <input name="supplier_name" required placeholder="e.g. Supplier D" />
            </label>
            <label className={styles.field}>
              Quote Reference
              <input name="quote_ref" placeholder="e.g. Q-2026-441" />
            </label>
            <label className={styles.field}>
              Goods Subtotal (₱)
              <input name="goods_php" required inputMode="decimal" placeholder="22610" />
            </label>
            <label className={styles.field}>
              Freight / Delivery Charge (₱)
              <input name="freight_php" inputMode="decimal" defaultValue="0" />
            </label>
            <label className={styles.field}>
              Freight Basis
              <select name="freight_included" defaultValue="false">
                <option value="false">Separate freight charge added</option>
                <option value="true">Delivery included in goods price</option>
              </select>
            </label>
            <label className={styles.field}>
              Promised Arrival Date (Need: {rfq.need_date})
              <input name="promised_arrival" type="date" defaultValue={rfq.need_date} />
            </label>
            <label className={styles.field}>
              Offer Valid Until (PR05 expiry check)
              <input name="valid_until" type="date" />
            </label>
            <label className={styles.field}>
              Technical Spec Match (PR05)
              <select name="is_technically_compliant" defaultValue="true">
                <option value="true">Matches approved specification</option>
                <option value="false">Different spec — non-compliant</option>
              </select>
            </label>
          </div>
          <div className={styles.actions}>
            <button type="submit" className={styles.btnPrimary} disabled={addPending}>
              {addPending ? 'Saving…' : 'Save Supplier Offer'}
            </button>
          </div>
        </form>
      )}

      <div className={qStyles.designNote}>
        <span>
          <strong>COMPARISON RULE:</strong> Rank complete, matching offers by delivered price and
          need date. Record the reason for any exception.
        </span>
        <span>{rfq.rfq_ref}</span>
      </div>
    </>
  );
}
