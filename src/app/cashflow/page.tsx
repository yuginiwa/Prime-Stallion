import Link from 'next/link';
import {
  ACCOUNT_TYPE_LABELS,
  COST_GROUP_LABELS,
  computeDashboardMetrics,
  formatPhp,
  type CostGroup,
} from '@/domain/cashflow';
import { canEncode, requireCashflowSession } from '@/lib/cashflow/auth';
import { getCashflowDataset } from '@/lib/cashflow/dal';
import { CashflowChart } from './CashflowChart';
import styles from './cashflow.module.css';

export const dynamic = 'force-dynamic';

export default async function CashflowOverviewPage() {
  const session = await requireCashflowSession({ nextPath: '/cashflow' });
  const data = await getCashflowDataset('/cashflow');
  const metrics = computeDashboardMetrics(
    data.accounts,
    data.projects,
    data.categories,
    data.transactions,
    data.todayIso,
  );

  const projectMap = new Map(data.projects.map((p) => [p.id, p]));
  const accountMap = new Map(data.accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(data.categories.map((c) => [c.id, c]));

  const expenseGroups: CostGroup[] = ['direct_project', 'overhead', 'tax_gov'];
  const totalOutflowGroups = Math.max(
    1,
    expenseGroups.reduce((sum, g) => sum + metrics.costGroupTotals[g], 0),
  );

  const recentCleared = data.transactions.filter((t) => t.status !== 'void').slice(0, 8);
  const writable = canEncode(session.profile.role);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Cash Flow Overview</h1>
          <p className={styles.pageSub}>
            As of {data.todayIso} (Asia/Manila) · {data.projects.filter((p) => p.status === 'active').length} active cost centers · {data.accounts.filter((a) => !a.is_archived).length} accounts
          </p>
        </div>
        <div className={styles.filters}>
          {writable && (
            <Link href="/cashflow/transactions?new=1" className={styles.btnPrimary}>
              + Record Entry
            </Link>
          )}
          <Link href="/cashflow/reports" className={styles.btnOutline}>
            Print / Export Statement
          </Link>
        </div>
      </div>

      <section className={styles.kpiGrid} aria-label="Key cash flow metrics">
        <article className={`${styles.kpiCard} ${styles.kpiCardDark}`}>
          <span className={styles.kpiLabel}>Total Liquid Cash</span>
          <strong className={styles.kpiValue}>{formatPhp(metrics.liquidCashCents)}</strong>
          <span className={styles.kpiHint}>
            {metrics.retentionEscrowCents > 0
              ? `+ ${formatPhp(metrics.retentionEscrowCents)} retention escrow`
              : 'Cleared bank, e-wallet & site cash'}
          </span>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Month Inflow</span>
          <strong className={`${styles.kpiValue} ${styles.positive}`}>
            {formatPhp(metrics.mtdInflowCents)}
          </strong>
          <span className={styles.kpiHint}>
            All-time cleared: {formatPhp(metrics.totalClearedInflowCents)}
          </span>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Month Outflow</span>
          <strong className={`${styles.kpiValue} ${styles.negative}`}>
            {formatPhp(metrics.mtdOutflowCents)}
          </strong>
          <span className={styles.kpiHint}>
            All-time cleared: {formatPhp(metrics.totalClearedOutflowCents)}
          </span>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Month Net Cash Flow</span>
          <strong
            className={`${styles.kpiValue} ${
              metrics.mtdNetCents >= 0 ? styles.positive : styles.negative
            }`}
          >
            {formatPhp(metrics.mtdNetCents, { signed: true })}
          </strong>
          <span className={styles.kpiHint}>Cleared inflows minus outflows</span>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>30-Day Projected Cash</span>
          <strong
            className={`${styles.kpiValue} ${
              metrics.projected30DayCents >= 0 ? '' : styles.negative
            }`}
          >
            {formatPhp(metrics.projected30DayCents)}
          </strong>
          <span className={styles.kpiHint}>
            60-day runway: {formatPhp(metrics.projected60DayCents)}
          </span>
        </article>
      </section>

      <div className={styles.twoCol}>
        <section className={styles.panel} aria-labelledby="trend-heading">
          <div className={styles.panelHead}>
            <h2 id="trend-heading">Monthly Cash Trend &amp; 60-Day Forecast</h2>
            <span className={styles.kpiHint}>Click any month to inspect</span>
          </div>
          <CashflowChart series={metrics.monthlySeries} />
        </section>

        <section className={styles.panel} aria-labelledby="upcoming-heading">
          <div className={styles.panelHead}>
            <h2 id="upcoming-heading">Upcoming Billings &amp; Payables</h2>
            <Link href="/cashflow/transactions?status=pending" className="under">
              View all pending
            </Link>
          </div>

          {metrics.upcomingItems.length === 0 ? (
            <p className={styles.kpiHint}>
              No pending progress billings or post-dated checks scheduled. Record a{' '}
              <strong>Pending</strong> entry to activate 30/60-day cash runway forecasting.
            </p>
          ) : (
            <ul className={styles.alertList}>
              {metrics.upcomingItems.slice(0, 6).map((item) => (
                <li
                  key={item.id}
                  className={`${styles.alertItem} ${item.isOverdue ? styles.alertOverdue : ''}`}
                >
                  <div>
                    <strong style={{ display: 'block', fontSize: '0.9rem' }}>
                      {item.description}
                    </strong>
                    <span className={styles.kpiHint}>
                      {item.isOverdue ? 'OVERDUE · ' : 'Due '}
                      {item.effectiveDue}
                      {item.counterparty ? ` · ${item.counterparty}` : ''}
                    </span>
                  </div>
                  <strong
                    className={item.txn_type === 'inflow' ? styles.positive : styles.negative}
                    style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                  >
                    {item.txn_type === 'inflow' ? '+' : '−'}
                    {formatPhp(item.amount_cents)}
                  </strong>
                </li>
              ))}
            </ul>
          )}

          <div style={{ borderTop: '1px solid #e6e4dc', paddingTop: '14px', display: 'grid', gap: '10px' }}>
            <span className={styles.kpiLabel}>Cleared Outflow Breakdown</span>
            {expenseGroups.map((group) => {
              const cents = metrics.costGroupTotals[group];
              const pct = Math.round((cents / totalOutflowGroups) * 100);
              return (
                <div key={group}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                    <span>{COST_GROUP_LABELS[group]}</span>
                    <strong>
                      {formatPhp(cents)} ({pct}%)
                    </strong>
                  </div>
                  <div className={styles.progressTrack}>
                    <div
                      className={`${styles.progressFill} ${group === 'overhead' ? styles.progressFillGold : ''}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className={styles.panel} aria-labelledby="accounts-heading">
        <div className={styles.panelHead}>
          <h2 id="accounts-heading">Active Accounts &amp; Wallets</h2>
          <Link href="/cashflow/accounts" className="under">
            Manage accounts
          </Link>
        </div>
        {metrics.accountBalances.filter((a) => !a.is_archived).length === 0 ? (
          <p className={styles.kpiHint}>
            No accounts added yet. An admin can add BDO/BPI bank accounts, GCash, or Site Petty Cash in{' '}
            <Link href="/cashflow/accounts" className="under">
              Accounts
            </Link>
            .
          </p>
        ) : (
          <div className={styles.accountCards}>
            {metrics.accountBalances
              .filter((a) => !a.is_archived)
              .map((acc) => (
                <article className={styles.accountCard} key={acc.id}>
                  <span className={styles.kpiLabel}>
                    {ACCOUNT_TYPE_LABELS[acc.account_type]}
                    {acc.account_last4 ? ` · ••${acc.account_last4}` : ''}
                  </span>
                  <strong style={{ fontSize: '1.05rem' }}>{acc.name}</strong>
                  <strong className={styles.kpiValue}>{formatPhp(acc.balanceCents)}</strong>
                  {(acc.pendingInflowCents > 0 || acc.pendingOutflowCents > 0) && (
                    <span className={styles.kpiHint}>
                      Pending: +{formatPhp(acc.pendingInflowCents)} / −{formatPhp(acc.pendingOutflowCents)}
                    </span>
                  )}
                </article>
              ))}
          </div>
        )}
      </section>

      <section className={styles.panel} aria-labelledby="recent-heading">
        <div className={styles.panelHead}>
          <h2 id="recent-heading">Recent Ledger Entries</h2>
          <Link href="/cashflow/transactions" className="under">
            Open full ledger
          </Link>
        </div>
        {recentCleared.length === 0 ? (
          <p className={styles.kpiHint}>No transactions recorded yet.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Project / Category</th>
                  <th>Description</th>
                  <th>Account</th>
                  <th>Status</th>
                  <th className={styles.num}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {recentCleared.map((t) => {
                  const proj = t.project_id ? projectMap.get(t.project_id) : null;
                  const acc = accountMap.get(t.account_id);
                  const cat = t.category_id ? categoryMap.get(t.category_id) : null;
                  return (
                    <tr key={t.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{t.txn_date}</td>
                      <td>
                        <span
                          className={`${styles.badge} ${
                            t.txn_type === 'inflow'
                              ? styles.badgeInflow
                              : t.txn_type === 'outflow'
                                ? styles.badgeOutflow
                                : styles.badgeTransfer
                          }`}
                        >
                          {t.txn_type}
                        </span>
                      </td>
                      <td>
                        <strong>{proj ? proj.name : 'Internal Transfer'}</strong>
                        {cat && <div className={styles.kpiHint}>{cat.name}</div>}
                      </td>
                      <td>
                        {t.description}
                        {t.reference_no && (
                          <div className={styles.kpiHint}>Ref: {t.reference_no}</div>
                        )}
                      </td>
                      <td>{acc?.name ?? '—'}</td>
                      <td>
                        <span
                          className={`${styles.badge} ${
                            t.status === 'cleared' ? styles.badgeCleared : styles.badgePending
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td
                        className={`${styles.num} ${
                          t.txn_type === 'inflow'
                            ? styles.positive
                            : t.txn_type === 'outflow'
                              ? styles.negative
                              : ''
                        }`}
                      >
                        <strong>
                          {t.txn_type === 'inflow' ? '+' : t.txn_type === 'outflow' ? '−' : ''}
                          {formatPhp(t.amount_cents)}
                        </strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
