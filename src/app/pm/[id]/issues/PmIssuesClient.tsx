'use client';

import { useActionState, useState, useTransition } from 'react';
import { type UserRole } from '@/domain/cashflow';
import {
  PM_ISSUE_KIND_LABELS,
  computeMaterialBalance,
  type PmIssueKind,
} from '@/domain/pm';
import type { PmProjectDetailDataset } from '@/lib/pm/dal';
import {
  createPmIssueAction,
  createPmMaterialAction,
  recordMaterialDeliveryAction,
  resolvePmIssueAction,
  type PmActionResult,
} from '../../actions';
import styles from '@/app/estimates/estimates.module.css';

const initialResult: PmActionResult = { ok: false, message: '' };

export function PmIssuesClient({
  role,
  detail,
}: {
  role: UserRole;
  detail: PmProjectDetailDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [showAddIssue, setShowAddIssue] = useState(false);
  const [showAddMaterial, setShowAddMaterial] = useState(false);
  const [deliveryMatId, setDeliveryMatId] = useState<string | null>(null);
  const [resolveMessage, setResolveMessage] = useState('');
  const [resolvePending, startResolveTransition] = useTransition();

  const [issueState, issueAction, issuePending] = useActionState(
    createPmIssueAction,
    initialResult,
  );
  const [matState, matAction, matPending] = useActionState(
    createPmMaterialAction,
    initialResult,
  );
  const [delState, delAction, delPending] = useActionState(
    recordMaterialDeliveryAction,
    initialResult,
  );

  const openIssues = detail.issues.filter((i) => i.status === 'open');
  const resolvedIssues = detail.issues.filter((i) => i.status !== 'open');
  const deliveryTarget = detail.materials.find((m) => m.id === deliveryMatId) ?? null;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Issues, RFIs &amp; Materials</h1>
          <p className={styles.pageSub}>
            {detail.cf.name} ({detail.cf.code}) · Track site blockers, client decisions, inspection
            findings, and delivery quantities (accepted vs rejected vs remaining).
          </p>
        </div>
        {canEdit && (
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.btnOutline}
              onClick={() => setShowAddMaterial((v) => !v)}
            >
              {showAddMaterial ? 'Hide Material Form' : '+ Order Material'}
            </button>
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => setShowAddIssue((v) => !v)}
            >
              {showAddIssue ? 'Hide Issue Form' : '+ Log Issue / RFI'}
            </button>
          </div>
        )}
      </div>

      {issueState.message && (
        <div className={issueState.ok ? styles.statusOk : styles.statusErr} role="status">
          {issueState.message}
        </div>
      )}
      {matState.message && (
        <div className={matState.ok ? styles.statusOk : styles.statusErr} role="status">
          {matState.message}
        </div>
      )}
      {delState.message && (
        <div className={delState.ok ? styles.statusOk : styles.statusErr} role="status">
          {delState.message}
        </div>
      )}
      {resolveMessage && (
        <div className={styles.statusOk} role="status">
          {resolveMessage}
        </div>
      )}

      {showAddIssue && canEdit && (
        <form action={issueAction} className={styles.panel} style={{ display: 'grid', gap: '12px' }}>
          <input type="hidden" name="pm_project_id" value={detail.pm.id} />
          <h2>Log Site Issue, RFI, Delivery Risk, or Inspection Finding</h2>
          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              Category
              <select name="issue_kind" defaultValue="site_issue">
                {(Object.keys(PM_ISSUE_KIND_LABELS) as PmIssueKind[]).map((k) => (
                  <option key={k} value={k}>
                    {PM_ISSUE_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              Priority
              <select name="priority" defaultValue="normal">
                <option value="high">High — impacts critical path</option>
                <option value="normal">Normal</option>
                <option value="low">Low</option>
              </select>
            </label>
            <label className={styles.field}>
              Title
              <input
                name="title"
                required
                placeholder="e.g. Confirm roofing delivery date with supplier"
              />
            </label>
            <label className={styles.field}>
              Owner
              <input name="owner_name" placeholder="e.g. Procurement / Site engineer" />
            </label>
            <label className={styles.field}>
              Affected Task Code (Optional)
              <input name="affected_task_code" placeholder="e.g. T-05" />
            </label>
            <label className={styles.field}>
              Due Date (Optional)
              <input name="due_date" type="date" />
            </label>
            <label className={styles.field}>
              Drawing Reference (Optional)
              <input name="drawing_ref" placeholder="e.g. A-04 Rev 02" />
            </label>
            <label className={styles.field}>
              Details / Impact
              <input name="description" placeholder="Action required and schedule/cost impact" />
            </label>
          </div>
          <div className={styles.actions}>
            <button type="submit" className={styles.btnPrimary} disabled={issuePending}>
              {issuePending ? 'Saving…' : 'Save Issue / RFI'}
            </button>
          </div>
        </form>
      )}

      {showAddMaterial && canEdit && (
        <form action={matAction} className={styles.panel} style={{ display: 'grid', gap: '12px' }}>
          <input type="hidden" name="pm_project_id" value={detail.pm.id} />
          <h2>Log Material Request / Purchase Order (P10)</h2>
          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              Material / Item Description
              <input name="item_name" required placeholder="e.g. Portland Cement (40kg bags)" />
            </label>
            <label className={styles.field}>
              Ordered Quantity
              <input name="ordered_qty" required inputMode="decimal" placeholder="100" />
            </label>
            <label className={styles.field}>
              Unit
              <input name="unit" defaultValue="bags" placeholder="bags, pcs, lengths, sqm" />
            </label>
            <label className={styles.field}>
              PO Reference (Optional)
              <input name="po_ref" placeholder="e.g. PO-2026-041" />
            </label>
            <label className={styles.field}>
              Cost Code (Optional)
              <input name="cost_code" placeholder="e.g. 04-MASONRY" />
            </label>
            <label className={styles.field}>
              Needed on Site Date
              <input name="needed_date" type="date" />
            </label>
          </div>
          <div className={styles.actions}>
            <button type="submit" className={styles.btnPrimary} disabled={matPending}>
              {matPending ? 'Saving…' : 'Save Material Order'}
            </button>
          </div>
        </form>
      )}

      {/* Open Issues & RFIs Table */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Open Issues, RFIs &amp; Decisions ({openIssues.length})</h2>
          <span className={styles.kpiHint}>Resolved history: {resolvedIssues.length}</span>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Kind &amp; Priority</th>
                <th>Issue / Decision</th>
                <th>Task / Drawing</th>
                <th>Owner</th>
                <th>Due</th>
                <th>Status</th>
                {canEdit && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {detail.issues.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 7 : 6} style={{ textAlign: 'center', padding: '20px' }}>
                    No issues, RFIs, or inspection findings logged yet.
                  </td>
                </tr>
              ) : (
                detail.issues.map((iss) => (
                  <tr key={iss.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{PM_ISSUE_KIND_LABELS[iss.issue_kind]}</div>
                      <span
                        className={`${styles.badge} ${
                          iss.priority === 'high' ? styles.badgeRed : styles.badgeGray
                        }`}
                      >
                        {iss.priority}
                      </span>
                    </td>
                    <td>
                      <strong>{iss.title}</strong>
                      {iss.description && <div className={styles.kpiHint}>{iss.description}</div>}
                      {iss.resolution_note && (
                        <div className={styles.kpiHint}>Resolution: {iss.resolution_note}</div>
                      )}
                    </td>
                    <td>
                      {[iss.affected_task_code, iss.drawing_ref].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td>{iss.owner_name || 'Unassigned'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{iss.due_date || '—'}</td>
                    <td>
                      <span
                        className={`${styles.badge} ${
                          iss.status === 'open' ? styles.badgeAmber : styles.badgeGreen
                        }`}
                      >
                        {iss.status}
                      </span>
                    </td>
                    {canEdit && (
                      <td>
                        {iss.status === 'open' ? (
                          <button
                            type="button"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            disabled={resolvePending}
                            onClick={() => {
                              startResolveTransition(async () => {
                                const res = await resolvePmIssueAction(
                                  detail.pm.id,
                                  iss.id,
                                  'Resolved by operations team',
                                );
                                setResolveMessage(res.message);
                              });
                            }}
                          >
                            Resolve
                          </button>
                        ) : (
                          <span className={styles.kpiHint}>Closed</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Materials & Delivery Receipts Table (P10) */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Materials &amp; Site Delivery Receipts</h2>
          <span className={styles.kpiHint}>
            Recording site deliveries updates accepted &amp; remaining quantities without creating
            duplicate finance payables.
          </span>
        </div>

        {deliveryTarget && canEdit && (
          <form
            action={async (fd) => {
              await delAction(fd);
              setDeliveryMatId(null);
            }}
            style={{
              padding: '14px',
              borderRadius: '8px',
              border: '1px solid #d6d4cb',
              background: '#f8f7f3',
              display: 'grid',
              gap: '10px',
            }}
          >
            <input type="hidden" name="pm_project_id" value={detail.pm.id} />
            <input type="hidden" name="material_id" value={deliveryTarget.id} />
            <strong>
              Record Delivery Receipt: {deliveryTarget.item_name} (Ordered:{' '}
              {deliveryTarget.ordered_qty} {deliveryTarget.unit})
            </strong>
            <div className={styles.fieldGrid}>
              <label className={styles.field}>
                Cumulative Delivered ({deliveryTarget.unit})
                <input
                  name="delivered_qty"
                  required
                  inputMode="decimal"
                  defaultValue={String(deliveryTarget.delivered_qty || '')}
                />
              </label>
              <label className={styles.field}>
                Damaged / Rejected ({deliveryTarget.unit})
                <input
                  name="rejected_qty"
                  inputMode="decimal"
                  defaultValue={String(deliveryTarget.rejected_qty || 0)}
                />
              </label>
              <label className={styles.field}>
                Delivery Receipt (DR) No.
                <input name="dr_ref" defaultValue={deliveryTarget.dr_ref} placeholder="e.g. DR-8821" />
              </label>
            </div>
            <div className={styles.actions}>
              <button type="submit" className={styles.btnPrimary} disabled={delPending}>
                {delPending ? 'Saving…' : 'Save Delivery Receipt'}
              </button>
              <button
                type="button"
                className={styles.btnOutline}
                onClick={() => setDeliveryMatId(null)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Item &amp; PO/DR</th>
                <th className={styles.num}>Ordered</th>
                <th className={styles.num}>Delivered</th>
                <th className={styles.num}>Rejected</th>
                <th className={styles.num}>Accepted</th>
                <th className={styles.num}>Remaining</th>
                <th>Status</th>
                {canEdit && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {detail.materials.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 8 : 7} style={{ textAlign: 'center', padding: '20px' }}>
                    No material orders logged yet.
                  </td>
                </tr>
              ) : (
                detail.materials.map((m) => {
                  const bal = computeMaterialBalance({
                    orderedQty: m.ordered_qty,
                    deliveredQty: m.delivered_qty,
                    rejectedQty: m.rejected_qty,
                  });
                  return (
                    <tr key={m.id}>
                      <td>
                        <strong>{m.item_name}</strong>
                        <div className={styles.kpiHint}>
                          {[m.po_ref, m.dr_ref, m.cost_code].filter(Boolean).join(' · ') || 'No PO/DR ref'}
                        </div>
                      </td>
                      <td className={styles.num}>
                        {m.ordered_qty} {m.unit}
                      </td>
                      <td className={styles.num}>{m.delivered_qty}</td>
                      <td className={styles.num}>{m.rejected_qty}</td>
                      <td className={styles.num}>
                        <strong>{bal.acceptedQty}</strong>
                      </td>
                      <td className={styles.num}>
                        <strong className={bal.remainingQty > 0 ? styles.warn : styles.positive}>
                          {bal.remainingQty}
                        </strong>
                      </td>
                      <td>
                        <span
                          className={`${styles.badge} ${
                            m.status === 'delivered'
                              ? styles.badgeGreen
                              : m.status === 'partially_delivered'
                                ? styles.badgeAmber
                                : styles.badgeGray
                          }`}
                        >
                          {m.status.replace('_', ' ')}
                        </span>
                      </td>
                      {canEdit && (
                        <td>
                          <button
                            type="button"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            onClick={() => setDeliveryMatId(m.id)}
                          >
                            Record delivery
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
