'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  COST_GROUP_LABELS,
  formatPhp,
  getEffectiveClearedDate,
  type AccountRow,
  type CategoryRow,
  type CostGroup,
  type ProjectRow,
  type TransactionRow,
  type UserRole,
} from '@/domain/cashflow';
import {
  classifyTransactionProofState,
  type TransactionDocumentRow,
  type TransactionProofExceptionRow,
} from '@/domain/cashflow-documents';
import { company } from '@/content/site';
import styles from '../cashflow.module.css';

export function ReportsClient({
  role = 'viewer',
  canExportPacks = false,
  accounts,
  projects,
  categories,
  transactions,
  documents = [],
  proofExceptions = [],
  todayIso,
  preparedBy,
}: {
  role?: UserRole;
  canExportPacks?: boolean;
  accounts: AccountRow[];
  projects: ProjectRow[];
  categories: CategoryRow[];
  transactions: TransactionRow[];
  documents?: TransactionDocumentRow[];
  proofExceptions?: TransactionProofExceptionRow[];
  todayIso: string;
  preparedBy: string;
}) {
  const monthStart = `${todayIso.slice(0, 7)}-01`;
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(todayIso);
  const [projectId, setProjectId] = useState('all');

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const projectDedicatedWalletIds = useMemo(() => {
    if (projectId === 'all') return new Set<string>();
    return new Set(
      accounts.filter((a) => a.dedicated_project_id === projectId).map((a) => a.id),
    );
  }, [accounts, projectId]);

  // Period filtering strictly uses cleared_date (falling back to txn_date) — A09 & A13
  const scoped = useMemo(() => {
    return transactions
      .filter((t) => {
        if (t.status !== 'cleared' || t.txn_type === 'transfer') return false;
        const clearedDate = getEffectiveClearedDate(t);
        if (fromDate && clearedDate < fromDate) return false;
        if (toDate && clearedDate > toDate) return false;
        if (projectId !== 'all' && t.project_id !== projectId) return false;
        return true;
      })
      .sort((a, b) => getEffectiveClearedDate(b).localeCompare(getEffectiveClearedDate(a)));
  }, [transactions, fromDate, toDate, projectId]);

  // Internal transfers kept completely separate from inflows/outflows (A03 & A13)
  const scopedTransfers = useMemo(() => {
    return transactions
      .filter((t) => {
        if (t.status !== 'cleared' || t.txn_type !== 'transfer') return false;
        const clearedDate = getEffectiveClearedDate(t);
        if (fromDate && clearedDate < fromDate) return false;
        if (toDate && clearedDate > toDate) return false;
        if (projectId !== 'all') {
          const touchesWallet =
            projectDedicatedWalletIds.has(t.account_id) ||
            (t.counterpart_account_id ? projectDedicatedWalletIds.has(t.counterpart_account_id) : false);
          if (!touchesWallet && t.project_id !== projectId) return false;
        }
        return true;
      })
      .sort((a, b) => getEffectiveClearedDate(b).localeCompare(getEffectiveClearedDate(a)));
  }, [transactions, fromDate, toDate, projectId, projectDedicatedWalletIds]);

  const summary = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    const byGroup: Record<CostGroup, number> = {
      revenue: 0,
      direct_project: 0,
      overhead: 0,
      tax_gov: 0,
    };

    for (const t of scoped) {
      if (t.txn_type === 'inflow') inflow += t.amount_cents;
      else outflow += t.amount_cents;
      const cat = t.category_id ? categoryMap.get(t.category_id) : undefined;
      if (cat) byGroup[cat.cost_group] += t.amount_cents;
    }
    return { inflow, outflow, net: inflow - outflow, byGroup };
  }, [scoped, categoryMap]);

  const totalTransfersCents = useMemo(
    () => scopedTransfers.reduce((sum, t) => sum + t.amount_cents, 0),
    [scopedTransfers],
  );

  // scope=cleared guarantees CSV matches this cleared statement and A4 PDF totals identically (A13)
  const csvParams = new URLSearchParams();
  csvParams.set('scope', 'cleared');
  if (fromDate) csvParams.set('from', fromDate);
  if (toDate) csvParams.set('to', toDate);
  if (projectId !== 'all') csvParams.set('project', projectId);

  return (
    <>
      <div className={styles.printHeader}>
        <div>
          <strong style={{ fontSize: '1.15rem' }}>{company.name}</strong>
          <div style={{ fontSize: '0.82rem', color: '#444' }}>
            Cash Flow Statement (Cleared Date Basis) · {fromDate || 'Beginning'} to{' '}
            {toDate || todayIso}
          </div>
        </div>
        <div style={{ textAlign: 'right', fontSize: '0.8rem', color: '#444' }}>
          <div>Prepared by: {preparedBy}</div>
          <div>Generated: {todayIso} · CONFIDENTIAL</div>
        </div>
      </div>

      <div className={`${styles.pageHead} ${styles.noPrint}`}>
        <div>
          <h1>Cash Flow Statement &amp; Exports</h1>
          <p className={styles.pageSub}>
            Period totals are strictly grouped by actual clearing date (Asia/Manila) and exclude
            internal account transfers so ledger, statement, PDF, and CSV agree to the centavo.
          </p>
        </div>
        <div className={styles.filters}>
          <a href={`/api/cashflow/export?${csvParams.toString()}`} className={styles.btnOutline}>
            Download Cleared CSV
          </a>
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={() => window.print()}
          >
            Print / Save as PDF
          </button>
        </div>
      </div>

      <section className={`${styles.panel} ${styles.noPrint}`} aria-label="Statement period">
        <div className={styles.filters}>
          <label className={styles.field} style={{ minWidth: '160px' }}>
            Cleared From
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </label>
          <label className={styles.field} style={{ minWidth: '160px' }}>
            Cleared To
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </label>
          <label className={styles.field} style={{ minWidth: '220px' }}>
            Project Scope
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="all">All Projects &amp; Overhead</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                  {p.is_archived ? ' (Removed)' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className={styles.kpiGrid} style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Period Cleared Inflows</span>
          <strong className={`${styles.kpiValue} ${styles.positive}`}>
            {formatPhp(summary.inflow)}
          </strong>
          <span className={styles.kpiHint}>Excludes internal transfers</span>
        </article>
        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Period Cleared Outflows</span>
          <strong className={`${styles.kpiValue} ${styles.negative}`}>
            {formatPhp(summary.outflow)}
          </strong>
          <span className={styles.kpiHint}>Excludes internal transfers</span>
        </article>
        <article className={`${styles.kpiCard} ${styles.kpiCardDark}`}>
          <span className={styles.kpiLabel}>Net Cash Movement</span>
          <strong className={styles.kpiValue}>
            {formatPhp(summary.net, { signed: true })}
          </strong>
          <span className={styles.kpiHint}>Cash flow only (not accrual profit)</span>
        </article>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Summary by Cost Group</h2>
          <span className={styles.kpiHint}>{scoped.length} cleared entries</span>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Group</th>
                <th className={styles.num}>Total Amount</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(COST_GROUP_LABELS) as CostGroup[]).map((group) => (
                <tr key={group}>
                  <td>{COST_GROUP_LABELS[group]}</td>
                  <td className={styles.num}>
                    <strong>{formatPhp(summary.byGroup[group])}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.panel}>
        <h2>Detailed Cleared Statement Entries</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Cleared Date</th>
                <th>Project</th>
                <th>Category</th>
                <th>Description &amp; Ref</th>
                <th>Account</th>
                <th className={styles.num}>Inflow</th>
                <th className={styles.num}>Outflow</th>
              </tr>
            </thead>
            <tbody>
              {scoped.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '24px' }}>
                    No cleared cash entries in this date range.
                  </td>
                </tr>
              ) : (
                scoped.map((t) => {
                  const effectiveCleared = getEffectiveClearedDate(t);
                  return (
                    <tr key={t.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <strong>{effectiveCleared}</strong>
                        {effectiveCleared !== t.txn_date && (
                          <div className={styles.kpiHint}>Entered {t.txn_date}</div>
                        )}
                      </td>
                      <td>{t.project_id ? projectMap.get(t.project_id)?.name ?? '—' : '—'}</td>
                      <td>{t.category_id ? categoryMap.get(t.category_id)?.name ?? '—' : '—'}</td>
                      <td>
                        {t.description}
                        {t.reference_no ? ` (${t.reference_no})` : ''}
                      </td>
                      <td>{accountMap.get(t.account_id)?.name ?? '—'}</td>
                      <td className={`${styles.num} ${styles.positive}`}>
                        {t.txn_type === 'inflow' ? formatPhp(t.amount_cents) : '—'}
                      </td>
                      <td className={`${styles.num} ${styles.negative}`}>
                        {t.txn_type === 'outflow' ? formatPhp(t.amount_cents) : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {scopedTransfers.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <div>
              <h2>Internal Account Transfers (Separate from Revenue &amp; Expense)</h2>
              <p className={styles.kpiHint}>
                {scopedTransfers.length} cleared transfer
                {scopedTransfers.length === 1 ? '' : 's'} totaling {formatPhp(totalTransfersCents)}{' '}
                — shown for reconciliation only and excluded from inflows/outflows above.
              </p>
            </div>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Cleared Date</th>
                  <th>From Account</th>
                  <th>To Account</th>
                  <th>Description</th>
                  <th className={styles.num}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {scopedTransfers.map((t) => (
                  <tr key={t.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{getEffectiveClearedDate(t)}</td>
                    <td>{accountMap.get(t.account_id)?.name ?? '—'}</td>
                    <td>
                      {t.counterpart_account_id
                        ? accountMap.get(t.counterpart_account_id)?.name ?? '—'
                        : '—'}
                    </td>
                    <td>{t.description}</td>
                    <td className={styles.num}>{formatPhp(t.amount_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Monthly Accounting Document Pack & Missing Proof Summary (D13, D16) */}
      <section className={`${styles.panel} ${styles.noPrint}`}>
        <div className={styles.panelHead}>
          <div>
            <h2>Monthly Accounting Pack &amp; Missing Proof</h2>
            <p className={styles.kpiHint}>
              Download a private ZIP grouped by project &amp; month with automatically named
              originals, <code>transactions.csv</code> (1 row per payment, never triple-counted),{' '}
              <code>documents.csv</code>, and <code>missing_proof.csv</code>.
            </p>
          </div>
          <div className={styles.filters}>
            <Link
              href={`/cashflow/receipts?queue=missing_proof&month=${encodeURIComponent(fromDate.slice(0, 7))}&project=${encodeURIComponent(projectId)}`}
              className={styles.btnOutline}
            >
              Inspect missing proof (
              {(() => {
                const excMap = new Map(proofExceptions.map((e) => [e.transaction_id, e]));
                const docsByTxn = new Map<string, TransactionDocumentRow[]>();
                for (const d of documents) {
                  const arr = docsByTxn.get(d.transaction_id) ?? [];
                  arr.push(d);
                  docsByTxn.set(d.transaction_id, arr);
                }
                return scoped.filter(
                  (t) =>
                    classifyTransactionProofState({
                      transaction: t,
                      documents: docsByTxn.get(t.id) ?? [],
                      exception: excMap.get(t.id) ?? null,
                    }) === 'missing_proof',
                ).length;
              })()}
              )
            </Link>
            {(canExportPacks || role === 'admin') && (
              <a
                href={`/api/cashflow/document-exports?month=${encodeURIComponent(fromDate.slice(0, 7))}&projectId=${encodeURIComponent(projectId)}`}
                className={styles.btnPrimary}
              >
                Export {fromDate.slice(0, 7)} ZIP Pack
              </a>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
