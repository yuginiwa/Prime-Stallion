'use client';

import Link from 'next/link';
import { useActionState, useState, useTransition } from 'react';
import {
  PROJECT_TYPE_LABELS,
  formatPhp,
  type ProjectCashPosition,
  type ProjectStatus,
  type UserRole,
} from '@/domain/cashflow';
import {
  toggleArchiveProjectAction,
  updateProjectStatusAction,
  type ActionResult,
} from '../actions';
import styles from '../cashflow.module.css';

const initialResult: ActionResult = { ok: false, message: '' };

export function ProjectsClient({
  role,
  positions,
}: {
  role: UserRole;
  positions: ProjectCashPosition[];
}) {
  const canWrite = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';
  const [statusFeedback, setStatusFeedback] = useState<{ ok: boolean; message: string } | null>(
    null,
  );
  const [showRemoved, setShowRemoved] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<ProjectCashPosition | null>(null);
  const [isUpdating, startUpdate] = useTransition();

  const [archiveState, archiveFormAction, archivePending] = useActionState(
    toggleArchiveProjectAction,
    initialResult,
  );

  const visiblePositions = positions.filter((p) => !p.is_archived);
  const removedPositions = positions.filter((p) => p.is_archived);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Projects &amp; Cost Centers</h1>
          <p className={styles.pageSub}>
            Open any project workspace to inspect contract billing, retention, cost budget,
            dedicated site cash on hand, and open payables or receivables.
          </p>
        </div>
        <div className={styles.filters}>
          {isAdmin && removedPositions.length > 0 && (
            <button
              type="button"
              className={styles.btnOutline}
              onClick={() => setShowRemoved((v) => !v)}
            >
              {showRemoved
                ? 'Hide removed'
                : `Show removed (${removedPositions.length})`}
            </button>
          )}
          {canWrite && (
            <Link href="/cashflow/projects/new" className={styles.btnPrimary}>
              + New project
            </Link>
          )}
        </div>
      </div>

      {statusFeedback && (
        <div
          className={statusFeedback.ok ? styles.statusOk : styles.statusErr}
          role="status"
        >
          {statusFeedback.message}
        </div>
      )}
      {archiveState.message && (
        <div
          className={archiveState.ok ? styles.statusOk : styles.statusErr}
          role="status"
        >
          {archiveState.message}
        </div>
      )}

      <section className={styles.panel}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Project</th>
                <th>Status</th>
                <th className={styles.num}>Approved Contract</th>
                <th className={styles.num}>Client Payments</th>
                <th className={styles.num}>Expenses Paid</th>
                <th className={styles.num}>Net Project Cash</th>
                <th className={styles.num}>Site Cash</th>
                <th>Cost Budget</th>
                <th>Workspace</th>
              </tr>
            </thead>
            <tbody>
              {visiblePositions.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '28px' }}>
                    No active projects to display.
                  </td>
                </tr>
              ) : (
                visiblePositions.map((p) => {
                  const overBudget = p.budgetUsedPct !== null && p.budgetUsedPct > 90;
                  const canRemove = isAdmin && p.code.toUpperCase() !== 'PS-OVERHEAD';
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link
                          href={`/cashflow/projects/${p.id}`}
                          style={{ fontWeight: 600, color: 'inherit', textDecoration: 'none' }}
                        >
                          {p.name}
                        </Link>
                        <div className={styles.kpiHint}>
                          {p.code} · {PROJECT_TYPE_LABELS[p.project_type]}
                          {p.location ? ` · ${p.location}` : ''}
                        </div>
                      </td>
                      <td>
                        {isAdmin ? (
                          <select
                            aria-label={`Status for ${p.name}`}
                            className={styles.select}
                            style={{ minHeight: '34px', fontSize: '0.82rem' }}
                            disabled={isUpdating}
                            defaultValue={p.status}
                            onChange={(e) => {
                              const next = e.target.value as ProjectStatus;
                              startUpdate(async () => {
                                const res = await updateProjectStatusAction(p.id, next);
                                setStatusFeedback({ ok: res.ok, message: res.message });
                              });
                            }}
                          >
                            <option value="active">Active</option>
                            <option value="completed">Completed</option>
                            <option value="on_hold">On Hold</option>
                          </select>
                        ) : (
                          <span className={`${styles.badge} ${styles.badgeCleared}`}>
                            {p.status}
                          </span>
                        )}
                      </td>
                      <td className={styles.num}>
                        {p.approvedContractCents > 0 ? (
                          formatPhp(p.approvedContractCents)
                        ) : (
                          <span className={styles.kpiHint}>Not set</span>
                        )}
                        {p.retentionOutstandingCents > 0 && (
                          <div className={styles.kpiHint}>
                            Retention held: {formatPhp(p.retentionOutstandingCents)}
                          </div>
                        )}
                      </td>
                      <td className={`${styles.num} ${styles.positive}`}>
                        <strong>{formatPhp(p.collectedCents)}</strong>
                        <div className={styles.kpiHint}>
                          {p.collectionPct !== null ? `${p.collectionPct}% collected` : 'Not set'}
                        </div>
                        {p.financingInflowCents > 0 && (
                          <div className={styles.kpiHint}>
                            Excl. {formatPhp(p.financingInflowCents)} financing
                          </div>
                        )}
                      </td>
                      <td className={`${styles.num} ${styles.negative}`}>
                        <strong>{formatPhp(p.spentCents)}</strong>
                        {p.unpaidCommitmentsCents > 0 ? (
                          <div className={styles.kpiHint}>
                            Committed: {formatPhp(p.unpaidCommitmentsCents)}
                          </div>
                        ) : (
                          <div className={styles.kpiHint}>
                            {p.hasCommitmentsTracked ? 'No unpaid bills' : 'Commitments not tracked'}
                          </div>
                        )}
                      </td>
                      <td
                        className={`${styles.num} ${
                          p.netCashCents >= 0 ? styles.positive : styles.negative
                        }`}
                      >
                        <strong>{formatPhp(p.netCashCents, { signed: true })}</strong>
                        <div className={styles.kpiHint}>Cash flow only</div>
                      </td>
                      <td className={styles.num}>
                        {p.siteWalletNames.length > 0 ? (
                          <>
                            <strong>{formatPhp(p.siteCashCents)}</strong>
                            <div className={styles.kpiHint}>{p.siteWalletNames.join(', ')}</div>
                          </>
                        ) : (
                          <span className={styles.kpiHint}>No site wallet</span>
                        )}
                      </td>
                      <td style={{ minWidth: '150px' }}>
                        {p.approvedBudgetCents > 0 && p.budgetUsedPct !== null ? (
                          <>
                            <div style={{ fontSize: '0.8rem' }}>
                              <strong>{p.budgetUsedPct}%</strong> of{' '}
                              {formatPhp(p.approvedBudgetCents)}
                            </div>
                            <div className={styles.progressTrack}>
                              <div
                                className={`${styles.progressFill} ${
                                  overBudget ? styles.progressFillWarn : styles.progressFillGold
                                }`}
                                style={{ width: `${Math.min(100, p.budgetUsedPct)}%` }}
                              />
                            </div>
                          </>
                        ) : (
                          <span className={styles.kpiHint}>Not set</span>
                        )}
                      </td>
                      <td>
                        <div className={styles.filters} style={{ gap: '6px' }}>
                          <Link
                            href={`/cashflow/projects/${p.id}`}
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                          >
                            Open workspace ›
                          </Link>
                          <Link
                            href={`/cashflow/transactions?project=${p.id}`}
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                          >
                            {p.txnCount} entries
                          </Link>
                          {canRemove && (
                            <button
                              type="button"
                              className={`${styles.btnDanger} ${styles.btnSmall}`}
                              onClick={() => setRemoveTarget(p)}
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Hidden / Soft-Deleted Projects Recovery Table (Admin Only, toggled off by default) */}
      {isAdmin && showRemoved && removedPositions.length > 0 && (
        <section className={styles.panel} aria-labelledby="removed-projects-heading">
          <div className={styles.panelHead}>
            <div>
              <h2 id="removed-projects-heading">Removed Projects (Preserved in Database)</h2>
              <p className={styles.kpiHint}>
                These projects are hidden from active dashboards and entry forms. Records remain
                permanently preserved in PostgreSQL and can be restored anytime.
              </p>
            </div>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Reason</th>
                  <th>Removed On</th>
                  <th className={styles.num}>Entries</th>
                  <th>Recovery</th>
                </tr>
              </thead>
              <tbody>
                {removedPositions.map((p) => (
                  <tr key={p.id} className={styles.rowVoid}>
                    <td>
                      <Link
                        href={`/cashflow/projects/${p.id}`}
                        style={{ fontWeight: 600, color: 'inherit' }}
                      >
                        {p.name}
                      </Link>
                      <div className={styles.kpiHint}>
                        {p.code} · {PROJECT_TYPE_LABELS[p.project_type]}
                      </div>
                    </td>
                    <td>{p.archive_reason || 'Removed from active view'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {p.archived_at ? p.archived_at.slice(0, 10) : '—'}
                    </td>
                    <td className={styles.num}>{p.txnCount}</td>
                    <td>
                      <form action={archiveFormAction}>
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="archive" value="false" />
                        <button
                          type="submit"
                          className={`${styles.btnOutline} ${styles.btnSmall}`}
                          disabled={archivePending}
                        >
                          Restore
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Soft-Delete Confirmation Modal (Admin Only) */}
      {removeTarget && isAdmin && (
        <div
          className={styles.drawerBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-project-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRemoveTarget(null);
          }}
        >
          <div className={styles.drawer} style={{ width: 'min(100%, 440px)' }}>
            <div className={styles.panelHead}>
              <h2 id="remove-project-title">Remove project from view?</h2>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() => setRemoveTarget(null)}
              >
                Cancel
              </button>
            </div>
            <p className={styles.kpiHint}>
              <strong>{removeTarget.name}</strong> ({removeTarget.code}) will be hidden from the
              Projects list, Cash Overview, and new entry forms.{' '}
              <strong>Nothing is deleted from the database</strong> — historical ledger entries and
              reports remain intact, and you can restore the project anytime.
            </p>
            {removeTarget.siteCashCents !== 0 && (
              <div className={styles.statusErr} role="alert">
                This project&apos;s dedicated site wallet still holds{' '}
                <strong>{formatPhp(removeTarget.siteCashCents)}</strong>. Transfer that cash back to
                a company account first.
              </div>
            )}
            <form
              action={async (fd) => {
                await archiveFormAction(fd);
                setRemoveTarget(null);
              }}
              style={{ display: 'grid', gap: '14px' }}
            >
              <input type="hidden" name="id" value={removeTarget.id} />
              <input type="hidden" name="archive" value="true" />
              <label className={styles.field}>
                Reason (Optional — saved to audit log)
                <input
                  name="archive_reason"
                  maxLength={300}
                  placeholder="e.g. Created by mistake, duplicate, or cancelled project"
                />
              </label>
              <div className={styles.filters} style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className={styles.btnOutline}
                  onClick={() => setRemoveTarget(null)}
                >
                  Keep visible
                </button>
                <button
                  type="submit"
                  className={styles.btnDanger}
                  disabled={archivePending || removeTarget.siteCashCents !== 0}
                >
                  {archivePending ? 'Removing…' : 'Hide project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
