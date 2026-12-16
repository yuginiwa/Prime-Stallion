'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import {
  PROJECT_TYPE_LABELS,
  formatPhp,
  type ProjectCashPosition,
  type ProjectStatus,
  type UserRole,
} from '@/domain/cashflow';
import { updateProjectStatusAction } from '../actions';
import styles from '../cashflow.module.css';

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
  const [isUpdating, startUpdate] = useTransition();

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
        {canWrite && (
          <Link href="/cashflow/projects/new" className={styles.btnPrimary}>
            + New project
          </Link>
        )}
      </div>

      {statusFeedback && (
        <div
          className={statusFeedback.ok ? styles.statusOk : styles.statusErr}
          role="status"
        >
          {statusFeedback.message}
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
              {positions.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '28px' }}>
                    No projects created yet.
                  </td>
                </tr>
              ) : (
                positions.map((p) => {
                  const overBudget = p.budgetUsedPct !== null && p.budgetUsedPct > 90;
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
    </>
  );
}
