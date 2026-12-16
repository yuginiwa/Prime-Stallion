'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import type { UserRole } from '@/domain/cashflow';
import { formatInvUnit } from '@/domain/inventory';
import type { InventoryDataset } from '@/lib/inventory/dal';
import { postInventoryMovementAction, type InvActionState } from '../../actions';
import styles from '@/app/estimates/estimates.module.css';
import inv from '../../inventory.module.css';

const INIT_STATE: InvActionState = { ok: false };

type OfflineDraft = {
  id: string;
  submissionKey: string;
  movementType: string;
  locationId: string;
  itemId: string;
  lotShade: string;
  binCode: string;
  demandId: string;
  qty: number;
  recipientName: string;
  conditionNote: string;
  createdAt: string;
};

const DRAFT_STORAGE_KEY = 'ps_inv_offline_drafts_v1';

function readStoredDrafts(): OfflineDraft[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as OfflineDraft[]) : [];
  } catch {
    return [];
  }
}

function makeSubKey(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function MovementsClient({
  role,
  dataset,
  todayIso,
  initialTab = 'issue-return',
}: {
  role: UserRole;
  dataset: InventoryDataset;
  todayIso: string;
  initialTab?: string;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [tab, setTab] = useState<'issue-return' | 'receive' | 'opening'>(
    initialTab === 'receive' ? 'receive' : initialTab === 'opening' ? 'opening' : 'issue-return',
  );

  // Pick default Silang FIN-01 Tile balance & demand
  const defaultLoc =
    dataset.locations.find((l) => l.code === 'ST-SILANG') ?? dataset.locations[0] ?? null;
  const defaultDemand =
    dataset.demands.find((d) => d.work_code === 'FIN-01' && d.required_lot_shade === 'Shade A') ??
    dataset.demands[0] ??
    null;

  const [selectedDemandId, setSelectedDemandId] = useState(defaultDemand?.id ?? '');
  const activeDemand =
    dataset.demands.find((d) => d.id === selectedDemandId) ?? defaultDemand ?? null;

  const matchingBalance =
    dataset.balances.find(
      (b) =>
        activeDemand &&
        b.location_id === activeDemand.location_id &&
        b.item_id === activeDemand.item_id,
    ) ??
    dataset.balances[0] ??
    null;

  const activeItem =
    dataset.items.find((i) => i.id === (activeDemand?.item_id ?? matchingBalance?.item_id)) ??
    dataset.items[0] ??
    null;

  // Card 1 & 2 state (Storekeeper Issue -> Foreman Confirm)
  const [issueRecipient, setIssueRecipient] = useState('Floor finish crew');
  const [issueQty, setIssueQty] = useState('2');
  const [issueReviewed, setIssueReviewed] = useState(false);
  const [issueSubKey, setIssueSubKey] = useState(() => makeSubKey('IS'));

  // Card 3 state (Storekeeper Return -> Unused usable OR Damaged hold)
  const issueMovements = dataset.movements.filter(
    (m) => m.movement_type === 'issue' || m.movement_type === 'direct_issue',
  );
  const [returnParentId, setReturnParentId] = useState(issueMovements[0]?.id ?? '');
  const [returnQty, setReturnQty] = useState('1');
  const [returnCondition, setReturnCondition] = useState<'usable' | 'damaged'>(
    initialTab === 'damaged' ? 'damaged' : 'usable',
  );
  const [keepReservedOnReturn, setKeepReservedOnReturn] = useState(true);
  const [returnSubKey, setReturnSubKey] = useState(() => makeSubKey('RT'));

  // Receive tab state (Procurement receipt or Direct Issue I11)
  const [recLocId, setRecLocId] = useState(defaultLoc?.id ?? '');
  const [recItemId, setRecItemId] = useState(activeItem?.id ?? '');
  const [recLot, setRecLot] = useState('Shade A');
  const [recBin, setRecBin] = useState('B-02');
  const [recQty, setRecQty] = useState('14');
  const [recRejected, setRecRejected] = useState('2');
  const [recDirectIssue, setRecDirectIssue] = useState(false);
  const [recSourceKey, setRecSourceKey] = useState('');
  const [recRecipient, setRecRecipient] = useState('Floor finish crew');

  // Offline draft queue (Waiting to sync)
  const [offlineDrafts, setOfflineDrafts] = useState<OfflineDraft[]>(readStoredDrafts);

  const [issueState, issueAction, issuePending] = useActionState(
    postInventoryMovementAction,
    INIT_STATE,
  );
  const [returnState, returnAction, returnPending] = useActionState(
    postInventoryMovementAction,
    INIT_STATE,
  );
  const [recState, recAction, recPending] = useActionState(
    postInventoryMovementAction,
    INIT_STATE,
  );

  const inStoreBefore = matchingBalance?.usable_qty ?? 0;
  const reservedBefore = matchingBalance?.reserved_qty ?? 0;
  const freeBefore = Math.max(0, inStoreBefore - reservedBefore);
  const availableToTask = reservedBefore + freeBefore;
  const parsedIssueQty = Math.max(0, Number(issueQty) || 0);
  const leftInStore = Math.max(0, inStoreBefore - parsedIssueQty);
  const unit = activeItem?.issue_unit ?? 'box';

  const selectedParentIssue =
    issueMovements.find((m) => m.id === returnParentId) ?? issueMovements[0] ?? null;
  const parsedReturnQty = Math.max(0, Number(returnQty) || 0);
  const afterReturnInStore =
    returnCondition === 'usable' ? inStoreBefore + parsedReturnQty : inStoreBefore;
  const afterReturnNetIssued =
    returnCondition === 'usable'
      ? Math.max(0, (activeDemand?.net_issued_qty ?? 0) - parsedReturnQty)
      : activeDemand?.net_issued_qty ?? 0;

  const saveOfflineDraft = () => {
    if (!matchingBalance || !activeItem) return;
    const draft: OfflineDraft = {
      id: `draft-${Date.now()}`,
      submissionKey: issueSubKey,
      movementType: 'issue',
      locationId: matchingBalance.location_id,
      itemId: activeItem.id,
      lotShade: matchingBalance.lot_shade,
      binCode: matchingBalance.bin_code,
      demandId: activeDemand?.id ?? '',
      qty: parsedIssueQty,
      recipientName: issueRecipient,
      conditionNote: 'Saved offline on site; waiting to sync',
      createdAt: new Date().toLocaleTimeString(),
    };
    const next = [draft, ...offlineDrafts];
    setOfflineDrafts(next);
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
    setIssueSubKey(makeSubKey('IS'));
  };

  const removeDraft = (id: string) => {
    const next = offlineDrafts.filter((d) => d.id !== id);
    setOfflineDrafts(next);
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const projCode = activeDemand?.project_code || 'PS-026';

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Issue and return materials</h1>
          <p className={styles.pageSub}>
            {projCode} / {activeDemand?.project_name || 'Silang Residence'} ·{' '}
            {activeDemand?.zone_name || 'Ground floor'} / {activeDemand?.work_code || 'FIN-01'} ·{' '}
            {activeItem ? `${activeItem.material_code} ${activeItem.name.toLowerCase()}` : 'Materials'}
          </p>
        </div>

        <div className={styles.actions}>
          <a
            href="/api/inventory/forms/material-slip"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Print A4 Issue/Return Slip
          </a>
          <Link href="/inventory" className={styles.btnOutline}>
            ‹ Back to stock
          </Link>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className={styles.filterBar} style={{ marginBottom: '18px' }}>
        <button
          type="button"
          className={tab === 'issue-return' ? styles.btnPrimary : styles.btnOutline}
          onClick={() => setTab('issue-return')}
        >
          Mobile Issue &amp; Return (Concept 02)
        </button>
        <button
          type="button"
          className={tab === 'receive' ? styles.btnPrimary : styles.btnOutline}
          onClick={() => setTab('receive')}
        >
          Receive from Procurement / Direct Issue
        </button>
        <button
          type="button"
          className={tab === 'opening' ? styles.btnPrimary : styles.btnOutline}
          onClick={() => setTab('opening')}
        >
          Opening Stock Cutover
        </button>
      </div>

      {issueState.error && <div className={styles.statusErr}>{issueState.error}</div>}
      {issueState.ok && <div className={styles.statusOk}>{issueState.message}</div>}
      {returnState.error && <div className={styles.statusErr}>{returnState.error}</div>}
      {returnState.ok && <div className={styles.statusOk}>{returnState.message}</div>}
      {recState.error && <div className={styles.statusErr}>{recState.error}</div>}
      {recState.ok && <div className={styles.statusOk}>{recState.message}</div>}

      {/* Offline Waiting-to-Sync Queue */}
      {offlineDrafts.length > 0 && (
        <section className={styles.panel} style={{ marginBottom: '18px' }}>
          <div className={styles.panelHead}>
            <h2>
              Offline site drafts <span className={inv.syncBadge}>Waiting to sync ({offlineDrafts.length})</span>
            </h2>
          </div>
          <p className={styles.pageSub} style={{ marginBottom: '12px' }}>
            Saved drafts have no effect on stock until synced. Retrying uses the same submission key
            to guarantee zero duplicate postings.
          </p>
          <div style={{ display: 'grid', gap: '10px' }}>
            {offlineDrafts.map((d) => (
              <form
                key={d.id}
                action={async (fd) => {
                  await issueAction(fd);
                  removeDraft(d.id);
                }}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '10px 12px',
                  border: '1px solid #d6d4cb',
                  borderRadius: '8px',
                  flexWrap: 'wrap',
                }}
              >
                <input type="hidden" name="movement_type" value={d.movementType} />
                <input type="hidden" name="location_id" value={d.locationId} />
                <input type="hidden" name="item_id" value={d.itemId} />
                <input type="hidden" name="bin_code" value={d.binCode} />
                <input type="hidden" name="lot_shade" value={d.lotShade} />
                <input type="hidden" name="demand_id" value={d.demandId} />
                <input type="hidden" name="qty" value={String(d.qty)} />
                <input type="hidden" name="recipient_name" value={d.recipientName} />
                <input type="hidden" name="condition_note" value={d.conditionNote} />
                <input type="hidden" name="submission_key" value={d.submissionKey} />
                <input type="hidden" name="effective_date" value={todayIso} />
                <div style={{ fontSize: '0.86rem' }}>
                  <strong>{d.submissionKey}</strong> · Issue {d.qty} to {d.recipientName} ({d.lotShade}) · Saved {d.createdAt}
                </div>
                <div className={styles.actions}>
                  <button type="submit" className={`${styles.btnPrimary} ${styles.btnSmall}`} disabled={!canEdit}>
                    Sync &amp; Post
                  </button>
                  <button
                    type="button"
                    className={`${styles.btnOutline} ${styles.btnSmall}`}
                    onClick={() => removeDraft(d.id)}
                  >
                    Discard
                  </button>
                </div>
              </form>
            ))}
          </div>
        </section>
      )}

      {/* CONCEPT 02: 3-CARD MOBILE ISSUE & RETURN WORKFLOW */}
      {tab === 'issue-return' && (
        <section className={inv.phoneGrid}>
          {/* CARD 1: Storekeeper / Issue — Release to crew */}
          <article className={inv.phoneCard}>
            <div style={{ display: 'grid', gap: '12px' }}>
              <div className={inv.phoneTop}>
                <span className={inv.phoneRole}>Storekeeper / Issue</span>
                <span className={inv.phoneProj}>{projCode}</span>
              </div>
              <h2 className={inv.phoneTitle}>Release to crew</h2>

              <label className={styles.field}>
                <span className={styles.label}>Work package</span>
                <select
                  className={styles.select}
                  value={activeDemand?.id ?? ''}
                  onChange={(e) => {
                    setSelectedDemandId(e.target.value);
                    setIssueReviewed(false);
                  }}
                >
                  {dataset.demands.map((d) => {
                    const it = dataset.items.find((i) => i.id === d.item_id);
                    return (
                      <option key={d.id} value={d.id}>
                        {d.work_code} · {d.zone_name} ({it?.material_code ?? ''})
                      </option>
                    );
                  })}
                </select>
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Item and batch</span>
                <input
                  className={styles.input}
                  readOnly
                  value={
                    activeItem && matchingBalance
                      ? `${activeItem.material_code} · ${matchingBalance.lot_shade}`
                      : 'Select work package'
                  }
                />
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Recipient</span>
                <input
                  className={styles.input}
                  value={issueRecipient}
                  onChange={(e) => {
                    setIssueRecipient(e.target.value);
                    setIssueReviewed(false);
                  }}
                  placeholder="Floor finish crew"
                />
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Quantity in {unit === 'box' ? 'boxes' : `${unit}s`}</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  className={styles.input}
                  value={issueQty}
                  onChange={(e) => {
                    setIssueQty(e.target.value);
                    setIssueReviewed(false);
                  }}
                />
              </label>

              <div className={inv.phoneSummaryRow} style={{ borderTop: '1px solid #eceae2', borderBottom: 'none' }}>
                <span>Available to {activeDemand?.work_code || 'FIN-01'}</span>
                <strong>{formatInvUnit(availableToTask, unit)}</strong>
              </div>
            </div>

            <div style={{ display: 'grid', gap: '8px' }}>
              <button
                type="button"
                className={inv.goldCta}
                onClick={() => setIssueReviewed(true)}
                disabled={parsedIssueQty <= 0 || parsedIssueQty > availableToTask}
              >
                Review issue
              </button>
              {parsedIssueQty > availableToTask && (
                <span style={{ fontSize: '0.78rem', color: '#b42318', textAlign: 'center' }}>
                  Blocked: exceeds available stock ({formatInvUnit(availableToTask, unit)})
                </span>
              )}
            </div>
          </article>

          {/* CARD 2: Foreman / Confirm — Issue summary */}
          <form
            className={inv.phoneCard}
            action={async (fd) => {
              await issueAction(fd);
              setIssueSubKey(makeSubKey('IS'));
              setIssueReviewed(false);
            }}
          >
            <input type="hidden" name="movement_type" value="issue" />
            <input type="hidden" name="location_id" value={matchingBalance?.location_id ?? ''} />
            <input type="hidden" name="item_id" value={activeItem?.id ?? ''} />
            <input type="hidden" name="bin_code" value={matchingBalance?.bin_code ?? 'B-02'} />
            <input type="hidden" name="lot_shade" value={matchingBalance?.lot_shade ?? 'Shade A'} />
            <input type="hidden" name="demand_id" value={activeDemand?.id ?? ''} />
            <input type="hidden" name="qty" value={String(parsedIssueQty)} />
            <input type="hidden" name="recipient_name" value={issueRecipient} />
            <input type="hidden" name="condition_note" value="Physical handover confirmed by Foreman" />
            <input type="hidden" name="reason" value={`Issued to ${issueRecipient} for ${activeDemand?.work_code ?? 'FIN-01'}`} />
            <input type="hidden" name="effective_date" value={todayIso} />
            <input type="hidden" name="submission_key" value={issueSubKey} />

            <div style={{ display: 'grid', gap: '10px' }}>
              <div className={inv.phoneTop}>
                <span className={inv.phoneRole}>Foreman / Confirm</span>
                <span className={inv.phoneProj}>{projCode}</span>
              </div>
              <h2 className={inv.phoneTitle}>Issue summary</h2>

              <div>
                <div className={inv.phoneSummaryRow}>
                  <span>Material</span>
                  <strong>{activeItem ? `${activeItem.material_code} ${activeItem.name.toLowerCase()}` : '—'}</strong>
                </div>
                <div className={inv.phoneSummaryRow}>
                  <span>In store before</span>
                  <strong>{formatInvUnit(inStoreBefore, unit)}</strong>
                </div>
                <div className={inv.phoneSummaryRow}>
                  <span>Issue now</span>
                  <strong>{formatInvUnit(parsedIssueQty, unit)}</strong>
                </div>
                <div className={inv.phoneSummaryRow}>
                  <span>Left in store</span>
                  <strong>{formatInvUnit(leftInStore, unit)}</strong>
                </div>
                <div className={inv.phoneSummaryRow} style={{ borderBottom: 'none' }}>
                  <span>Issued to</span>
                  <strong>{issueRecipient || 'Crew'}</strong>
                </div>
              </div>

              <div className={inv.phoneInfoSlate}>
                <strong>Confirm physical handover</strong>
                <span>Submission key · {issueSubKey}</span>
                {issueReviewed && <span style={{ color: '#146c43', fontWeight: 700 }}>Ready for Foreman acknowledgement</span>}
              </div>
            </div>

            <div style={{ display: 'grid', gap: '8px' }}>
              <button
                type="submit"
                className={inv.goldCta}
                disabled={
                  !canEdit ||
                  issuePending ||
                  !matchingBalance ||
                  parsedIssueQty <= 0 ||
                  parsedIssueQty > availableToTask
                }
              >
                {issuePending ? 'Posting…' : 'Acknowledge issue'}
              </button>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={saveOfflineDraft}
                disabled={!matchingBalance || parsedIssueQty <= 0}
              >
                Save offline draft (Waiting to sync)
              </button>
            </div>
          </form>

          {/* CARD 3: Storekeeper / Return — Receive unused or damaged stock */}
          <form
            className={inv.phoneCard}
            action={async (fd) => {
              await returnAction(fd);
              setReturnSubKey(makeSubKey('RT'));
            }}
          >
            <input
              type="hidden"
              name="movement_type"
              value={returnCondition === 'usable' ? 'return_usable' : 'return_damaged'}
            />
            <input type="hidden" name="location_id" value={selectedParentIssue?.location_id ?? matchingBalance?.location_id ?? ''} />
            <input type="hidden" name="item_id" value={selectedParentIssue?.item_id ?? activeItem?.id ?? ''} />
            <input type="hidden" name="bin_code" value={selectedParentIssue?.bin_code ?? matchingBalance?.bin_code ?? 'B-02'} />
            <input type="hidden" name="lot_shade" value={selectedParentIssue?.lot_shade ?? matchingBalance?.lot_shade ?? 'Shade A'} />
            <input type="hidden" name="demand_id" value={selectedParentIssue?.demand_id ?? activeDemand?.id ?? ''} />
            <input type="hidden" name="parent_movement_id" value={selectedParentIssue?.id ?? ''} />
            <input type="hidden" name="recipient_name" value={selectedParentIssue?.recipient_name ?? issueRecipient} />
            <input type="hidden" name="keep_reserved" value={keepReservedOnReturn ? 'true' : 'false'} />
            <input
              type="hidden"
              name="condition_note"
              value={returnCondition === 'usable' ? 'Unopened · Usable' : 'Damaged · Placed in inspection hold'}
            />
            <input
              type="hidden"
              name="reason"
              value={
                returnCondition === 'usable'
                  ? `Unused return linked to ${selectedParentIssue?.movement_ref ?? 'issue'}`
                  : `Damaged return to hold from ${selectedParentIssue?.movement_ref ?? 'issue'}`
              }
            />
            <input type="hidden" name="effective_date" value={todayIso} />
            <input type="hidden" name="submission_key" value={returnSubKey} />

            <div style={{ display: 'grid', gap: '12px' }}>
              <div className={inv.phoneTop}>
                <span className={inv.phoneRole}>Storekeeper / Return</span>
                <span className={inv.phoneProj}>{projCode}</span>
              </div>
              <h2 className={inv.phoneTitle}>
                {returnCondition === 'usable' ? 'Receive unused stock' : 'Receive damaged return'}
              </h2>

              <label className={styles.field}>
                <span className={styles.label}>Original issue</span>
                <select
                  className={styles.select}
                  value={selectedParentIssue?.id ?? ''}
                  onChange={(e) => setReturnParentId(e.target.value)}
                >
                  {issueMovements.length === 0 ? (
                    <option value="">No prior issues yet</option>
                  ) : (
                    issueMovements.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.movement_ref} · {formatInvUnit(m.qty, m.unit_snapshot)} ({m.lot_shade})
                      </option>
                    ))
                  )}
                </select>
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Returned {unit === 'box' ? 'boxes' : `${unit}s`}</span>
                <input
                  type="number"
                  name="qty"
                  min="1"
                  step="1"
                  className={styles.input}
                  value={returnQty}
                  onChange={(e) => setReturnQty(e.target.value)}
                />
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Condition</span>
                <select
                  className={styles.select}
                  value={returnCondition}
                  onChange={(e) =>
                    setReturnCondition(e.target.value === 'damaged' ? 'damaged' : 'usable')
                  }
                >
                  <option value="usable">Unopened · Usable</option>
                  <option value="damaged">Damaged · Hold for review (excluded from usable)</option>
                </select>
              </label>

              {returnCondition === 'usable' ? (
                <div className={inv.phoneInfoGreen}>
                  <span>After return</span>
                  <strong>
                    {afterReturnInStore} in store · {afterReturnNetIssued} net issued
                  </strong>
                  <label style={{ display: 'flex', gap: '6px', alignItems: 'center', fontSize: '0.8rem' }}>
                    <input
                      type="checkbox"
                      checked={keepReservedOnReturn}
                      onChange={(e) => setKeepReservedOnReturn(e.target.checked)}
                    />
                    Keep reserved for {activeDemand?.work_code || 'FIN-01'}
                  </label>
                </div>
              ) : (
                <div className={inv.phoneInfoWarn}>
                  <strong>Held for review (I12)</strong>
                  <span>
                    Enters inspection hold. Usable stock stays at {inStoreBefore} — damaged returns
                    never increase available inventory.
                  </span>
                </div>
              )}
            </div>

            <button
              type="submit"
              className={inv.goldCta}
              disabled={!canEdit || returnPending || !selectedParentIssue || parsedReturnQty <= 0}
            >
              {returnPending
                ? 'Posting…'
                : returnCondition === 'usable'
                  ? 'Accept return'
                  : 'Record damaged hold'}
            </button>
          </form>
        </section>
      )}

      {/* RECEIVE FROM PROCUREMENT OR DIRECT ISSUE (I02 / I10 / I11) */}
      {tab === 'receive' && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Receive from Procurement (or Direct Issue to Crew)</h2>
          </div>
          <p className={styles.pageSub} style={{ marginBottom: '16px' }}>
            Accepted goods become usable stock (or go straight to task net issued if Direct Issue is
            checked — zero store increase). Rejected goods never enter usable inventory.
          </p>

          <form action={recAction} className={styles.formGrid}>
            <input type="hidden" name="movement_type" value={recDirectIssue ? 'direct_issue' : 'receipt'} />
            <input type="hidden" name="effective_date" value={todayIso} />
            <input type="hidden" name="keep_reserved" value="true" />

            <label className={styles.field}>
              <span className={styles.label}>Destination site / store</span>
              <select
                name="location_id"
                className={styles.select}
                value={recLocId}
                onChange={(e) => setRecLocId(e.target.value)}
                required
              >
                {dataset.locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.code})
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Catalog material</span>
              <select
                name="item_id"
                className={styles.select}
                value={recItemId}
                onChange={(e) => setRecItemId(e.target.value)}
                required
              >
                {dataset.items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.material_code} · {i.name} ({i.issue_unit})
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Work package demand (optional)</span>
              <select name="demand_id" className={styles.select} defaultValue={activeDemand?.id ?? ''}>
                <option value="">Free warehouse stock</option>
                {dataset.demands.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.project_code} · {d.work_code} ({d.demand_ref})
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Lot or shade</span>
              <input
                name="lot_shade"
                className={styles.input}
                value={recLot}
                onChange={(e) => setRecLot(e.target.value)}
                required
              />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Destination bin</span>
              <input
                name="bin_code"
                className={styles.input}
                value={recBin}
                onChange={(e) => setRecBin(e.target.value)}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Accepted quantity</span>
              <input
                type="number"
                name="qty"
                min="1"
                step="1"
                className={styles.input}
                value={recQty}
                onChange={(e) => setRecQty(e.target.value)}
                required
              />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Rejected quantity (excluded from usable)</span>
              <input
                type="number"
                name="rejected_qty"
                min="0"
                step="1"
                className={styles.input}
                value={recRejected}
                onChange={(e) => setRecRejected(e.target.value)}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Procurement receipt / event key (prevents duplicates)</span>
              <input
                name="source_event_key"
                className={styles.input}
                value={recSourceKey}
                onChange={(e) => setRecSourceKey(e.target.value)}
                placeholder="e.g. GR-2026-0024-T01"
              />
            </label>

            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span style={{ display: 'flex', gap: '8px', alignItems: 'center', fontWeight: 700, fontSize: '0.88rem' }}>
                <input
                  type="checkbox"
                  checked={recDirectIssue}
                  onChange={(e) => setRecDirectIssue(e.target.checked)}
                />
                Direct delivery to crew (I11): post receipt &amp; issue together — store usable balance stays unchanged
              </span>
            </label>

            {recDirectIssue && (
              <label className={styles.field}>
                <span className={styles.label}>Receiving crew / foreman</span>
                <input
                  name="recipient_name"
                  className={styles.input}
                  value={recRecipient}
                  onChange={(e) => setRecRecipient(e.target.value)}
                  required
                />
              </label>
            )}

            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Condition &amp; delivery notes</span>
              <input
                name="condition_note"
                className={styles.input}
                placeholder="e.g. PO-2026-0031 delivery; 2 cracked boxes returned on supplier truck"
              />
            </label>

            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={!canEdit || recPending}>
                {recPending
                  ? 'Posting…'
                  : recDirectIssue
                    ? 'Post Direct Issue Receipt'
                    : 'Post Goods Receipt to Stock'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* OPENING STOCK CUTOVER (I01) */}
      {tab === 'opening' && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Approved Opening Stock Cutover</h2>
          </div>
          <p className={styles.pageSub} style={{ marginBottom: '16px' }}>
            Enter verified physical balances at cutover time. Use a unique cutover source event key
            so historical receipts included in opening stock are never double-imported (I01).
          </p>
          <form action={recAction} className={styles.formGrid}>
            <input type="hidden" name="movement_type" value="opening" />
            <input type="hidden" name="effective_date" value={todayIso} />
            <input type="hidden" name="keep_reserved" value="true" />

            <label className={styles.field}>
              <span className={styles.label}>Location</span>
              <select name="location_id" className={styles.select} defaultValue={defaultLoc?.id ?? ''} required>
                {dataset.locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Material</span>
              <select name="item_id" className={styles.select} defaultValue={activeItem?.id ?? ''} required>
                {dataset.items.map((i) => (
                  <option key={i.id} value={i.id}>{i.material_code} · {i.name}</option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Bin</span>
              <input name="bin_code" className={styles.input} defaultValue="B-02" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Lot / Shade</span>
              <input name="lot_shade" className={styles.input} defaultValue="Shade A" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Opening quantity</span>
              <input type="number" name="qty" min="1" step="1" className={styles.input} defaultValue="3" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Ownership</span>
              <select name="ownership_type" className={styles.select} defaultValue="company">
                <option value="company">Company-owned</option>
                <option value="client_supplied">Client-supplied</option>
              </select>
            </label>
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Unique cutover event key (I01 guard)</span>
              <input
                name="source_event_key"
                className={styles.input}
                placeholder="e.g. cutover:ST-SILANG:T-01:2026-12-18"
                required
              />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={!canEdit || recPending}>
                {recPending ? 'Posting…' : 'Post Approved Opening Stock'}
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
