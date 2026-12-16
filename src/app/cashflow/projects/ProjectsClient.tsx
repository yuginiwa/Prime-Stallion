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
  createProjectAction,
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
  const [showForm, setShowForm] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState('');
  const [isUpdating, startUpdate] = useTransition();

  const [createState, createFormAction, createPending] = useActionState(
    createProjectAction,
    initialResult,
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Project Cash Positions</h1>
          <p className={styles.pageSub}>
            Monitor contract collections, direct construction costs, budget utilization, and net cash per project.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={() => setShowForm((v) => !v)}
          >
            {showForm ? 'Close Form' : '+ New Project / Cost Center'}
          </button>
        )}
      </div>

      {createState.message && (
        <div className={createState.ok ? styles.statusOk : styles.statusErr} role="status">
          {createState.message}
        </div>
      )}
      {statusFeedback && (
        <div className={styles.statusOk} role="status">
          {statusFeedback}
        </div>
      )}

      {showForm && canWrite && (
        <section className={styles.panel} aria-labelledby="new-project-title">
          <h2 id="new-project-title">Add Project / Cost Center</h2>
          <form action={createFormAction} className={styles.fieldGrid}>
            <label className={styles.field}>
              Project Code
              <input name="code" required maxLength={32} placeholder="e.g. PS-2026-004" />
            </label>
            <label className={styles.field}>
              Project Name
              <input name="name" required maxLength={160} placeholder="e.g. Avida Settings Nuvali" />
            </label>
            <label className={styles.field}>
              Client Name
              <input name="client_name" maxLength={160} placeholder="Owner / Developer" />
            </label>
            <label className={styles.field}>
              Site Location
              <input name="location" maxLength={160} placeholder="City, Province" />
            </label>
            <label className={styles.field}>
              Project Lane
              <select name="project_type" defaultValue="build">
                {Object.entries(PROJECT_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              Status
              <select name="status" defaultValue="active">
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="on_hold">On Hold</option>
              </select>
            </label>
            <label className={styles.field}>
              Contract Amount (PHP)
              <input name="contract_amount" inputMode="decimal" defaultValue="0" />
            </label>
            <label className={styles.field}>
              Estimated Cost Budget (PHP)
              <input name="budget" inputMode="decimal" defaultValue="0" />
            </label>
            <label className={styles.field}>
              Retention % (0–50)
              <input name="retention_pct" type="number" step="0.5" min="0" max="50" defaultValue="0" />
            </label>
            <label className={styles.field}>
              Start Date (Optional)
              <input name="start_date" type="date" />
            </label>
            <div className={`${styles.filters} ${styles.fieldFull}`}>
              <button type="submit" className={styles.btnPrimary} disabled={createPending}>
                {createPending ? 'Creating…' : 'Create Project'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className={styles.panel}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Project</th>
                <th>Status</th>
                <th className={styles.num}>Contract</th>
                <th className={styles.num}>Collected</th>
                <th className={styles.num}>Spent</th>
                <th className={styles.num}>Net Cash</th>
                <th>Budget Burn</th>
                <th>Ledger</th>
              </tr>
            </thead>
            <tbody>
              {positions.map((p) => {
                const overBudget = p.budgetUsedPct !== null && p.budgetUsedPct > 90;
                return (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.name}</strong>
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
                              setStatusFeedback(res.message);
                            });
                          }}
                        >
                          <option value="active">Active</option>
                          <option value="completed">Completed</option>
                          <option value="on_hold">On Hold</option>
                        </select>
                      ) : (
                        <span className={`${styles.badge} ${styles.badgeCleared}`}>{p.status}</span>
                      )}
                    </td>
                    <td className={styles.num}>
                      {p.contract_amount_cents > 0 ? formatPhp(p.contract_amount_cents) : '—'}
                      {p.retentionCents > 0 && (
                        <div className={styles.kpiHint}>
                          Ret ({p.retention_pct}%): {formatPhp(p.retentionCents)}
                        </div>
                      )}
                    </td>
                    <td className={`${styles.num} ${styles.positive}`}>
                      <strong>{formatPhp(p.collectedCents)}</strong>
                      {p.collectionPct !== null && (
                        <div className={styles.kpiHint}>{p.collectionPct}% collected</div>
                      )}
                    </td>
                    <td className={`${styles.num} ${styles.negative}`}>
                      <strong>{formatPhp(p.spentCents)}</strong>
                      {p.pendingOutflowCents > 0 && (
                        <div className={styles.kpiHint}>
                          Pending: {formatPhp(p.pendingOutflowCents)}
                        </div>
                      )}
                    </td>
                    <td
                      className={`${styles.num} ${
                        p.netCashCents >= 0 ? styles.positive : styles.negative
                      }`}
                    >
                      <strong>{formatPhp(p.netCashCents, { signed: true })}</strong>
                    </td>
                    <td style={{ minWidth: '140px' }}>
                      {p.budget_cents > 0 ? (
                        <>
                          <div style={{ fontSize: '0.8rem' }}>
                            <strong>{p.budgetUsedPct ?? 0}%</strong> of {formatPhp(p.budget_cents)}
                          </div>
                          <div className={styles.progressTrack}>
                            <div
                              className={`${styles.progressFill} ${
                                overBudget ? styles.progressFillWarn : styles.progressFillGold
                              }`}
                              style={{ width: `${Math.min(100, p.budgetUsedPct ?? 0)}%` }}
                            />
                          </div>
                        </>
                      ) : (
                        <span className={styles.kpiHint}>No budget cap</span>
                      )}
                    </td>
                    <td>
                      <Link
                        href={`/cashflow/transactions?project=${p.id}`}
                        className={`${styles.btnOutline} ${styles.btnSmall}`}
                      >
                        {p.txnCount} entries ↗
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
