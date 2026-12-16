'use client';

import Link from 'next/link';
import { useActionState, useState, useTransition } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  OPERATIONAL_STAGE_LABELS,
  checkTurnoverReadiness,
  computeProjectProgress,
} from '@/domain/pm';
import type { PmProjectDetailDataset } from '@/lib/pm/dal';
import {
  completeHandoverAction,
  createPmPunchItemAction,
  updatePunchItemStatusAction,
  type PmActionResult,
} from '../../actions';
import styles from '@/app/estimates/estimates.module.css';

const initialResult: PmActionResult = { ok: false, message: '' };

const KIND_LABELS: Record<'punch' | 'closeout_doc' | 'warranty', string> = {
  punch: 'Punch list defect',
  closeout_doc: 'Closeout document',
  warranty: 'Warranty / post-handover',
};

export function PmTurnoverClient({
  role,
  detail,
}: {
  role: UserRole;
  detail: PmProjectDetailDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';
  const [showAddItem, setShowAddItem] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusPending, startStatusTransition] = useTransition();

  const [addState, addAction, addPending] = useActionState(
    createPmPunchItemAction,
    initialResult,
  );
  const [handoverState, handoverAction, handoverPending] = useActionState(
    completeHandoverAction,
    initialResult,
  );

  const prog = computeProjectProgress(detail.tasks);
  const readiness = checkTurnoverReadiness(detail.punchItems);
  const isHandedOver =
    detail.pm.operational_stage === 'handed_over' || detail.pm.operational_stage === 'closed';

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Turnover, Punch List &amp; Warranty</h1>
          <p className={styles.pageSub}>
            {detail.cf.name} ({detail.cf.code}) · Stage:{' '}
            <strong>{OPERATIONAL_STAGE_LABELS[detail.pm.operational_stage]}</strong> · Verified
            physical progress: <strong>{prog.verifiedPct}%</strong>
            {detail.pm.handover_date && ` · Handed over ${formatShortDate(detail.pm.handover_date)}`}
          </p>
        </div>
        <div className={styles.actions}>
          <Link href={`/cashflow/projects/${detail.cf.id}`} className={styles.btnOutline}>
            View retention &amp; final billing ›
          </Link>
          {canEdit && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => setShowAddItem((v) => !v)}
            >
              {showAddItem ? 'Hide Form' : '+ Add Punch / Closeout Item'}
            </button>
          )}
        </div>
      </div>

      {addState.message && (
        <div className={addState.ok ? styles.statusOk : styles.statusErr} role="status">
          {addState.message}
        </div>
      )}
      {handoverState.message && (
        <div className={handoverState.ok ? styles.statusOk : styles.statusErr} role="status">
          {handoverState.message}
        </div>
      )}
      {statusMessage && (
        <div className={styles.statusOk} role="status">
          {statusMessage}
        </div>
      )}

      {/* Handover Readiness Banner (P17) */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <div>
            <h2>Handover Readiness Gate (P17)</h2>
            <p className={styles.kpiHint}>
              A project cannot be marked Handed Over while any handover-blocking punch defect or
              closeout document remains unresolved — even at 100% physical progress.
            </p>
          </div>
          {isHandedOver ? (
            <span className={`${styles.badge} ${styles.badgeGreen}`}>
              Handed Over {detail.pm.handover_date ? `(${detail.pm.handover_date})` : ''}
            </span>
          ) : readiness.readyForHandover ? (
            <span className={`${styles.badge} ${styles.badgeGreen}`}>
              Ready for Handover (0 blockers)
            </span>
          ) : (
            <span className={`${styles.badge} ${styles.badgeRed}`}>
              Blocked — {readiness.openBlockers} item{readiness.openBlockers === 1 ? '' : 's'} open
            </span>
          )}
        </div>

        {!readiness.readyForHandover && !isHandedOver && (
          <div className={styles.statusWarn}>
            <strong>Open handover blockers:</strong> {readiness.blockerLabels.join(' · ')}
          </div>
        )}

        {isHandedOver ? (
          <div className={styles.statusOk}>
            Handover is complete. Linked Cash Flow records (final billings, retention release) and
            warranty defect tracking below remain open and accessible.
          </div>
        ) : (
          isAdmin && (
            <form action={handoverAction} className={styles.actions}>
              <input type="hidden" name="pm_project_id" value={detail.pm.id} />
              <button
                type="submit"
                className={styles.btnPrimary}
                disabled={handoverPending || !readiness.readyForHandover}
                title={
                  readiness.readyForHandover
                    ? 'Record official project handover'
                    : 'Resolve all handover-blocking items first'
                }
              >
                {handoverPending ? 'Completing Handover…' : 'Complete Official Handover'}
              </button>
              {!readiness.readyForHandover && (
                <span className={styles.kpiHint}>
                  Verify and close every blocking punch or closeout item below to unlock handover.
                </span>
              )}
            </form>
          )
        )}
      </section>

      {showAddItem && canEdit && (
        <form action={addAction} className={styles.panel} style={{ display: 'grid', gap: '12px' }}>
          <input type="hidden" name="pm_project_id" value={detail.pm.id} />
          <h2>Add Punch Defect, Closeout Document, or Warranty Item</h2>
          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              Item Type
              <select name="item_kind" defaultValue={isHandedOver ? 'warranty' : 'punch'}>
                <option value="punch">Punch list defect</option>
                <option value="closeout_doc">Closeout document (as-built / permit / manual)</option>
                <option value="warranty">Warranty / post-handover call-back</option>
              </select>
            </label>
            <label className={styles.field}>
              Location / Zone
              <input name="location_zone" placeholder="e.g. Master bath / Ground floor" />
            </label>
            <label className={styles.field}>
              Description
              <input
                name="description"
                required
                placeholder="e.g. Re-grout shower corner tile and re-test leak"
              />
            </label>
            <label className={styles.field}>
              Trade
              <input name="trade" placeholder="e.g. Finishes / Plumbing / Electrical" />
            </label>
            <label className={styles.field}>
              Responsible Owner
              <input name="owner_name" placeholder="e.g. Site engineer / Subcontractor" />
            </label>
            <label className={styles.field}>
              Target Close Date
              <input name="due_date" type="date" />
            </label>
            <label className={styles.field}>
              Handover Gate
              <select name="blocks_handover" defaultValue={isHandedOver ? 'false' : 'true'}>
                <option value="true">Blocks handover until verified closed</option>
                <option value="false">Non-blocking (informational / warranty)</option>
              </select>
            </label>
          </div>
          <div className={styles.actions}>
            <button type="submit" className={styles.btnPrimary} disabled={addPending}>
              {addPending ? 'Saving…' : 'Save Turnover Item'}
            </button>
          </div>
        </form>
      )}

      {/* Punch List, Closeout & Warranty Table */}
      <section className={styles.panel}>
        <h2>Punch List, Closeout Checklist &amp; Warranty Log ({detail.punchItems.length})</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Category &amp; Gate</th>
                <th>Location &amp; Description</th>
                <th>Trade / Owner</th>
                <th>Due</th>
                <th>Status</th>
                {canEdit && <th>Workflow</th>}
              </tr>
            </thead>
            <tbody>
              {detail.punchItems.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 6 : 5} style={{ textAlign: 'center', padding: '20px' }}>
                    No punch list, closeout documents, or warranty items logged yet.
                  </td>
                </tr>
              ) : (
                detail.punchItems.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{KIND_LABELS[item.item_kind]}</div>
                      {item.blocks_handover && (
                        <span className={`${styles.badge} ${styles.badgeRed}`}>
                          Blocks handover
                        </span>
                      )}
                    </td>
                    <td>
                      <strong>{item.description}</strong>
                      {item.location_zone && (
                        <div className={styles.kpiHint}>Zone: {item.location_zone}</div>
                      )}
                    </td>
                    <td>
                      {[item.trade, item.owner_name].filter(Boolean).join(' · ') || 'Unassigned'}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{item.due_date || '—'}</td>
                    <td>
                      <span
                        className={`${styles.badge} ${
                          item.status === 'verified_closed'
                            ? styles.badgeGreen
                            : item.status === 'corrected'
                              ? styles.badgeBlue
                              : styles.badgeAmber
                        }`}
                      >
                        {item.status.replace('_', ' ')}
                      </span>
                    </td>
                    {canEdit && (
                      <td>
                        <div className={styles.actions}>
                          {item.status === 'open' && (
                            <button
                              type="button"
                              className={`${styles.btnOutline} ${styles.btnSmall}`}
                              disabled={statusPending}
                              onClick={() => {
                                startStatusTransition(async () => {
                                  const res = await updatePunchItemStatusAction(
                                    detail.pm.id,
                                    item.id,
                                    'corrected',
                                  );
                                  setStatusMessage(res.message);
                                });
                              }}
                            >
                              Mark corrected
                            </button>
                          )}
                          {item.status !== 'verified_closed' && (
                            <button
                              type="button"
                              className={`${styles.btnPrimary} ${styles.btnSmall}`}
                              disabled={statusPending}
                              onClick={() => {
                                startStatusTransition(async () => {
                                  const res = await updatePunchItemStatusAction(
                                    detail.pm.id,
                                    item.id,
                                    'verified_closed',
                                  );
                                  setStatusMessage(res.message);
                                });
                              }}
                            >
                              Verify closed
                            </button>
                          )}
                          {item.status === 'verified_closed' && (
                            <button
                              type="button"
                              className={`${styles.btnOutline} ${styles.btnSmall}`}
                              disabled={statusPending}
                              onClick={() => {
                                startStatusTransition(async () => {
                                  const res = await updatePunchItemStatusAction(
                                    detail.pm.id,
                                    item.id,
                                    'open',
                                  );
                                  setStatusMessage(res.message);
                                });
                              }}
                            >
                              Reopen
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
    </>
  );
}
