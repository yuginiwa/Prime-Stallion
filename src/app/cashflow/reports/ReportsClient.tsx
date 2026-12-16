'use client';

import { useMemo, useState } from 'react';
import {
  COST_GROUP_LABELS,
  formatPhp,
  type AccountRow,
  type CategoryRow,
  type CostGroup,
  type ProjectRow,
  type TransactionRow,
} from '@/domain/cashflow';
import { company } from '@/content/site';
import styles from '../cashflow.module.css';

export function ReportsClient({
  accounts,
  projects,
  categories,
  transactions,
  todayIso,
  preparedBy,
}: {
  accounts: AccountRow[];
  projects: ProjectRow[];
  categories: CategoryRow[];
  transactions: TransactionRow[];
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

  const scoped = useMemo(() => {
    return transactions.filter((t) => {
      if (t.status !== 'cleared' || t.txn_type === 'transfer') return false;
      if (fromDate && t.txn_date < fromDate) return false;
      if (toDate && t.txn_date > toDate) return false;
      if (projectId !== 'all' && t.project_id !== projectId) return false;
      return true;
    });
  }, [transactions, fromDate, toDate, projectId]);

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

  const csvParams = new URLSearchParams();
  if (fromDate) csvParams.set('from', fromDate);
  if (toDate) csvParams.set('to', toDate);
  if (projectId !== 'all') csvParams.set('project', projectId);

  return (
    <>
      <div className={styles.printHeader}>
        <div>
          <strong style={{ fontSize: '1.15rem' }}>{company.name}</strong>
          <div style={{ fontSize: '0.82rem', color: '#444' }}>
            Cash Flow Statement · {fromDate || 'Beginning'} to {toDate || todayIso}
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
            Filter cleared cash activity by period or project, then print an A4 statement or export to CSV.
          </p>
        </div>
        <div className={styles.filters}>
          <a href={`/api/cashflow/export?${csvParams.toString()}`} className={styles.btnOutline}>
            Download CSV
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
            From Date
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </label>
          <label className={styles.field} style={{ minWidth: '160px' }}>
            To Date
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </label>
          <label className={styles.field} style={{ minWidth: '220px' }}>
            Project Scope
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="all">All Projects &amp; Overhead</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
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
        </article>
        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Period Cleared Outflows</span>
          <strong className={`${styles.kpiValue} ${styles.negative}`}>
            {formatPhp(summary.outflow)}
          </strong>
        </article>
        <article className={`${styles.kpiCard} ${styles.kpiCardDark}`}>
          <span className={styles.kpiLabel}>Net Cash Movement</span>
          <strong className={styles.kpiValue}>
            {formatPhp(summary.net, { signed: true })}
          </strong>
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
        <h2>Detailed Statement Entries</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Date</th>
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
                scoped.map((t) => (
                  <tr key={t.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{t.txn_date}</td>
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
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
