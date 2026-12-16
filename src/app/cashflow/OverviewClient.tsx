'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useState } from 'react';
import {
  ACCOUNT_TYPE_LABELS,
  COST_GROUP_LABELS,
  formatManilaDateReadable,
  formatPhp,
  formatShortDate,
  type AccountBalance,
  type CategoryRow,
  type CostGroup,
  type DailyForecastResult,
  type MonthlyCashPoint,
  type OpenItemSummary,
  type ProjectAccountRow,
  type ProjectCashPosition,
  type ProjectRow,
  type ScheduledCashEvent,
  type TransactionDraftRow,
  type TransactionRow,
  type UserRole,
} from '@/domain/cashflow';
import {
  classifyTransactionProofState,
  type TransactionDocumentRow,
  type TransactionProofExceptionRow,
} from '@/domain/cashflow-documents';
import { rescheduleExpectedDateAction, type ActionResult } from './actions';
import { CashflowChart } from './CashflowChart';
import { DailyForecastChart } from './DailyForecastChart';
import { RecordEntryDrawer, type EntryDrawerPreset } from './RecordEntryDrawer';
import styles from './cashflow.module.css';

const initialResult: ActionResult = { ok: false, message: '' };

export function OverviewClient({
  role,
  todayIso,
  v2SchemaReady,
  accounts,
  projects,
  projectPositions,
  categories,
  projectAccounts,
  openItems,
  transactions,
  documents = [],
  proofExceptions = [],
  drafts,
  forecast7,
  forecast30,
  forecast60,
  retentionEscrowCents,
  costGroupTotals,
  monthlySeries,
}: {
  role: UserRole;
  todayIso: string;
  v2SchemaReady: boolean;
  accounts: AccountBalance[];
  projects: ProjectRow[];
  projectPositions: ProjectCashPosition[];
  categories: CategoryRow[];
  projectAccounts: ProjectAccountRow[];
  openItems: OpenItemSummary[];
  transactions: TransactionRow[];
  documents?: TransactionDocumentRow[];
  proofExceptions?: TransactionProofExceptionRow[];
  drafts: TransactionDraftRow[];
  forecast7: DailyForecastResult;
  forecast30: DailyForecastResult;
  forecast60: DailyForecastResult;
  retentionEscrowCents: number;
  costGroupTotals: Record<CostGroup, number>;
  monthlySeries: MonthlyCashPoint[];
}) {
  const router = useRouter();
  const canWrite = role === 'admin' || role === 'encoder';

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPreset, setDrawerPreset] = useState<EntryDrawerPreset | undefined>(undefined);
  const [rescheduleTarget, setRescheduleTarget] = useState<ScheduledCashEvent | null>(null);
  const [rescheduleState, rescheduleAction, reschedulePending] = useActionState(
    rescheduleExpectedDateAction,
    initialResult,
  );

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const visibleProjects = projects.filter((p) => !p.is_archived);
  const visiblePositions = projectPositions.filter((p) => !p.is_archived);
  const activeProjects = visiblePositions.filter((p) => p.status === 'active');
  const sevenWindowLabel = `${formatShortDate(forecast7.startDate)}–${formatShortDate(forecast7.endDate)}`;
  const endDateShort = formatShortDate(forecast7.endDate);

  const expenseGroups: CostGroup[] = ['direct_project', 'overhead', 'tax_gov'];
  const totalOutflowGroups = Math.max(
    1,
    expenseGroups.reduce((sum, g) => sum + costGroupTotals[g], 0),
  );
  const recentNonVoid = transactions.filter((t) => t.status !== 'void').slice(0, 8);

  const proofSummary = (() => {
    let missingProof = 0;
    let awaitingReview = 0;
    let uploadFailed = 0;
    const excMap = new Map(proofExceptions.map((e) => [e.transaction_id, e]));
    const docsByTxn = new Map<string, TransactionDocumentRow[]>();
    for (const d of documents) {
      const arr = docsByTxn.get(d.transaction_id) ?? [];
      arr.push(d);
      docsByTxn.set(d.transaction_id, arr);
    }
    for (const t of transactions) {
      if (t.status === 'void') continue;
      const st = classifyTransactionProofState({
        transaction: t,
        documents: docsByTxn.get(t.id) ?? [],
        exception: excMap.get(t.id) ?? null,
      });
      if (st === 'missing_proof') missingProof += 1;
      else if (st === 'awaiting_review') awaitingReview += 1;
      else if (st === 'upload_failed') uploadFailed += 1;
    }
    return { missingProof, awaitingReview, uploadFailed };
  })();

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Cash overview</h1>
          <p className={styles.pageSub}>
            {formatManilaDateReadable(todayIso)} / Manila time · {activeProjects.length} active{' '}
            {activeProjects.length === 1 ? 'project' : 'projects'}
          </p>
        </div>

        <div className={styles.filters}>
          <select
            aria-label="Jump to project workspace"
            className={styles.select}
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) router.push(`/cashflow/projects/${e.target.value}`);
            }}
          >
            <option value="">All projects</option>
            {visibleProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name}
              </option>
            ))}
          </select>

          {canWrite && (
            <Link href="/cashflow/projects/new" className={styles.btnOutline}>
              + New project
            </Link>
          )}
          {canWrite && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => {
                setDrawerPreset(undefined);
                setDrawerOpen(true);
              }}
            >
              + Record entry
            </button>
          )}
        </div>
      </div>

      {!v2SchemaReady && role === 'admin' && (
        <div className={styles.infoBanner} role="status">
          <span>
            <strong>Migration available:</strong> Run{' '}
            <code>supabase/migrations/002_cashflow_v2_workflows.sql</code> in Supabase SQL Editor to
            unlock Open Items, Partial Settlements, Project Wallet Links, and Drafts.
          </span>
        </div>
      )}

      {rescheduleState.message && (
        <div className={rescheduleState.ok ? styles.statusOk : styles.statusErr} role="status">
          {rescheduleState.message}
        </div>
      )}

      {/* Row 1: 4 Executive Cash KPIs (Mockup Page 1) */}
      <section className={styles.kpiGrid} aria-label="7-day cash flow summary">
        <article className={`${styles.kpiCard} ${styles.kpiCardDark}`}>
          <span className={styles.kpiLabel}>Available cash</span>
          <strong className={styles.kpiValue}>
            {formatPhp(forecast7.startingCashCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>
            {retentionEscrowCents > 0
              ? `Cleared, unrestricted (+ ${formatPhp(retentionEscrowCents, { wholeOnly: true })} retention)`
              : 'Cleared, unrestricted funds'}
          </span>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Due to pay</span>
          <strong className={`${styles.kpiValue} ${styles.negative}`}>
            {formatPhp(forecast7.dueToPayCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>
            {sevenWindowLabel} · {forecast7.dueToPayCount}{' '}
            {forecast7.dueToPayCount === 1 ? 'payment' : 'payments'}
          </span>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Expected collections</span>
          <strong className={`${styles.kpiValue} ${styles.positive}`}>
            {formatPhp(forecast7.expectedCollectionsCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>
            {sevenWindowLabel} · {forecast7.expectedCollectionsCount}{' '}
            {forecast7.expectedCollectionsCount === 1 ? 'billing' : 'billings'}
          </span>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Projected on {endDateShort}</span>
          <strong
            className={`${styles.kpiValue} ${
              forecast7.closingCashCents < 0 ? styles.negative : ''
            }`}
          >
            {formatPhp(forecast7.closingCashCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>If scheduled items clear on time</span>
        </article>
      </section>

      {/* Priority Shortfall Alert Banner (Mockup Page 1) */}
      {forecast7.firstShortfallDay && forecast7.shortfallGapCents > 0 && (
        <div className={styles.alertBanner} role="alert">
          <div className={styles.alertBannerLeft}>
            <span className={styles.alertDot} aria-hidden="true">!</span>
            <span>
              <strong>
                {forecast7.firstShortfallDay.label} leaves a{' '}
                {formatPhp(forecast7.shortfallGapCents, { wholeOnly: true })} gap.
              </strong>{' '}
              {forecast7.nextCollectionAfterShortfall
                ? `The next scheduled collection comes ${forecast7.nextCollectionAfterShortfall.daysLater} day${forecast7.nextCollectionAfterShortfall.daysLater === 1 ? '' : 's'} later.`
                : 'No later collection is scheduled in the next 7 days.'}
            </span>
          </div>
          <Link href="/cashflow/transactions?status=pending" className={styles.alertBannerLink}>
            Review payments ›
          </Link>
        </div>
      )}

      {/* Row 2: Daily Cash Forecast Line Chart + Needs Attention */}
      <div className={styles.twoCol}>
        <section className={styles.panel} aria-label="Daily cash forecast">
          <DailyForecastChart
            forecast7={forecast7}
            forecast30={forecast30}
            forecast60={forecast60}
          />
        </section>

        <section className={styles.panel} aria-labelledby="needs-attention-heading">
          <div className={styles.panelHead}>
            <h2 id="needs-attention-heading">Needs attention</h2>
            <Link href="/cashflow/transactions?status=pending" className={styles.attentionAction}>
              View all ›
            </Link>
          </div>

          {forecast7.needsAttention.length === 0 ? (
            <p className={styles.kpiHint}>
              No overdue collections or scheduled payments in the next 7 days. Add a client billing or
              supplier bill inside a project workspace to forecast daily balances.
            </p>
          ) : (
            <ul className={styles.attentionList}>
              {forecast7.needsAttention.slice(0, 6).map((ev) => {
                const proj = ev.projectId ? projectMap.get(ev.projectId) : null;
                return (
                  <li key={`${ev.sourceKind}-${ev.id}`} className={styles.attentionRow}>
                    <span
                      className={`${styles.attentionDate} ${
                        ev.isOverdue ? styles.attentionOverdue : ''
                      }`}
                    >
                      {ev.isOverdue ? 'Overdue' : formatShortDate(ev.effectiveDate)}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ display: 'block', overflowWrap: 'anywhere' }}>
                        {proj ? `${proj.name} · ` : ''}
                        {ev.title}
                      </strong>
                      {ev.expectedDate && ev.expectedDate !== ev.dueDate && (
                        <span className={styles.kpiHint}>
                          Orig due {formatShortDate(ev.dueDate)}
                        </span>
                      )}
                    </div>
                    <strong
                      className={ev.direction === 'inflow' ? styles.positive : styles.negative}
                      style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                    >
                      {formatPhp(ev.amountCents, { wholeOnly: true })}
                    </strong>
                    {ev.isOverdue && ev.direction === 'inflow' && canWrite ? (
                      <button
                        type="button"
                        className={styles.attentionAction}
                        onClick={() => setRescheduleTarget(ev)}
                      >
                        Follow up ›
                      </button>
                    ) : ev.sourceKind === 'open_item' && canWrite ? (
                      <button
                        type="button"
                        className={styles.attentionAction}
                        onClick={() => {
                          setDrawerPreset({
                            txnType: ev.direction === 'inflow' ? 'inflow' : 'outflow',
                            projectId: ev.projectId ?? undefined,
                            openItemId: ev.id,
                            amountPhp: (ev.amountCents / 100).toFixed(2),
                            description: ev.title,
                            counterparty: ev.counterparty,
                            startStep: 2,
                          });
                          setDrawerOpen(true);
                        }}
                      >
                        {ev.direction === 'inflow' ? 'Collect ›' : 'Review ›'}
                      </button>
                    ) : (
                      <Link
                        href="/cashflow/transactions?status=pending"
                        className={styles.attentionAction}
                      >
                        Review ›
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <p className={styles.kpiHint} style={{ marginTop: 'auto' }}>
            Overdue collections stay out of the forecast until rescheduled.
          </p>
        </section>
      </div>

      {/* Row 3: Project Cash Flow Horizontal Strip (Mockup Page 1) */}
      <section className={styles.panel} aria-labelledby="project-strip-heading">
        <div className={styles.panelHead}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', flexWrap: 'wrap' }}>
            <h2 id="project-strip-heading">Project cash flow</h2>
            <span className={styles.kpiHint}>Since each project started</span>
          </div>
          <Link href="/cashflow/projects" className={styles.attentionAction}>
            All projects ›
          </Link>
        </div>

        <div className={styles.projectStrip}>
          {visiblePositions.slice(0, 6).map((p) => (
            <Link
              key={p.id}
              href={`/cashflow/projects/${p.id}`}
              className={styles.projectStripItem}
            >
              <strong>{p.name}</strong>
              <strong
                className={p.netCashCents >= 0 ? styles.positive : styles.negative}
                style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
              >
                {formatPhp(p.netCashCents, { signed: true, wholeOnly: true })} ›
              </strong>
            </Link>
          ))}
        </div>
      </section>

      {/* Below the fold: Monthly Trend, Cost Groups, Accounts & Recent Transactions */}
      <div className={styles.twoCol}>
        <section className={styles.panel} aria-labelledby="monthly-trend-heading">
          <div className={styles.panelHead}>
            <h2 id="monthly-trend-heading">Monthly cash trend</h2>
            <span className={styles.kpiHint}>
              30d projected: {formatPhp(forecast30.closingCashCents, { wholeOnly: true })} · 60d:{' '}
              {formatPhp(forecast60.closingCashCents, { wholeOnly: true })}
            </span>
          </div>
          <CashflowChart series={monthlySeries} />
        </section>

        <section className={styles.panel} aria-labelledby="cost-groups-heading">
          <div className={styles.panelHead}>
            <h2 id="cost-groups-heading">Cleared outflow breakdown</h2>
            <Link href="/cashflow/reports" className={styles.attentionAction}>
              Statement ›
            </Link>
          </div>
          <div style={{ display: 'grid', gap: '14px' }}>
            {expenseGroups.map((group) => {
              const cents = costGroupTotals[group];
              const pct = Math.round((cents / totalOutflowGroups) * 100);
              return (
                <div key={group}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem' }}>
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

      <section className={styles.panel} aria-labelledby="accounts-strip-heading">
        <div className={styles.panelHead}>
          <h2 id="accounts-strip-heading">Company accounts &amp; site wallets</h2>
          <Link href="/cashflow/accounts" className={styles.attentionAction}>
            Manage accounts ›
          </Link>
        </div>
        <div className={styles.accountCards}>
          {accounts
            .filter((a) => !a.is_archived)
            .map((acc) => (
              <article className={styles.accountCard} key={acc.id}>
                <span className={styles.kpiHint}>
                  {ACCOUNT_TYPE_LABELS[acc.account_type]}
                  {acc.dedicated_project_id ? ' · Dedicated site wallet' : ' · Shared'}
                </span>
                <strong>{acc.name}</strong>
                <strong style={{ font: '700 1.35rem/1.1 var(--font-space), Arial, sans-serif' }}>
                  {formatPhp(acc.balanceCents)}
                </strong>
              </article>
            ))}
        </div>
      </section>

      {recentNonVoid.length > 0 && (
        <section className={styles.panel} aria-labelledby="recent-txns-heading">
          <div className={styles.panelHead}>
            <h2 id="recent-txns-heading">Recent ledger entries</h2>
            <Link href="/cashflow/transactions" className={styles.attentionAction}>
              Full ledger ›
            </Link>
          </div>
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
                {recentNonVoid.map((t) => (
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
                      <strong>
                        {t.project_id ? projectMap.get(t.project_id)?.name ?? '—' : 'Internal Transfer'}
                      </strong>
                      {t.category_id && (
                        <div className={styles.kpiHint}>
                          {categoryMap.get(t.category_id)?.name ?? ''}
                        </div>
                      )}
                    </td>
                    <td>{t.description}</td>
                    <td>{accountMap.get(t.account_id)?.name ?? '—'}</td>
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
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Receipt Proof Queues Shortcut Strip */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <div>
            <h2>Supporting documents &amp; proof queues</h2>
            <p className={styles.kpiHint}>
              Entries missing receipts, failed uploads, or awaiting review (independent from bank
              clearing status).
            </p>
          </div>
          <div className={styles.filters}>
            <Link
              href="/cashflow/receipts?queue=missing_proof"
              className={`${styles.btnOutline} ${styles.btnSmall}`}
            >
              Missing proof ({proofSummary.missingProof})
            </Link>
            <Link
              href="/cashflow/receipts?queue=awaiting_review"
              className={`${styles.btnOutline} ${styles.btnSmall}`}
            >
              Awaiting review ({proofSummary.awaitingReview})
            </Link>
            {proofSummary.uploadFailed > 0 && (
              <Link
                href="/cashflow/receipts?queue=upload_failed"
                className={`${styles.btnDanger} ${styles.btnSmall}`}
              >
                Upload failed ({proofSummary.uploadFailed})
              </Link>
            )}
            <Link href="/cashflow/receipts" className={`${styles.btnPrimary} ${styles.btnSmall}`}>
              Find a receipt ›
            </Link>
          </div>
        </div>
      </section>

      {/* Guided 3-step Record Entry Drawer */}
      {drawerOpen && canWrite && (
        <RecordEntryDrawer
          key={`${drawerPreset?.openItemId ?? 'new'}-${drawerPreset?.projectId ?? ''}`}
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          accounts={accounts}
          projects={projects}
          categories={categories}
          projectAccounts={projectAccounts}
          openItems={openItems}
          transactions={transactions}
          drafts={drafts}
          todayIso={todayIso}
          preset={drawerPreset}
        />
      )}

      {/* Follow up / Reschedule Overdue Receivable Drawer (A02) */}
      {rescheduleTarget && canWrite && (
        <div
          className={styles.drawerBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="reschedule-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRescheduleTarget(null);
          }}
        >
          <div className={styles.drawer} style={{ width: 'min(100%, 420px)' }}>
            <div className={styles.panelHead}>
              <h2 id="reschedule-title">Follow up &amp; reschedule</h2>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() => setRescheduleTarget(null)}
              >
                Close
              </button>
            </div>
            <p className={styles.kpiHint}>
              <strong>{rescheduleTarget.title}</strong> ({formatPhp(rescheduleTarget.amountCents)}) was
              originally due on <strong>{rescheduleTarget.dueDate}</strong>. Recording a revised
              expected date brings it back into the daily forecast while preserving the original due
              date.
            </p>
            <form
              action={async (fd) => {
                await rescheduleAction(fd);
                setRescheduleTarget(null);
              }}
              style={{ display: 'grid', gap: '14px' }}
            >
              <input type="hidden" name="id" value={rescheduleTarget.id} />
              <input type="hidden" name="kind" value={rescheduleTarget.sourceKind} />
              <label className={styles.field}>
                Revised expected date
                <input
                  type="date"
                  name="expected_date"
                  required
                  min={todayIso}
                  defaultValue={forecast7.endDate}
                />
              </label>
              <div className={styles.filters}>
                <button type="submit" className={styles.btnPrimary} disabled={reschedulePending}>
                  {reschedulePending ? 'Saving…' : 'Save revised date'}
                </button>
                <button
                  type="button"
                  className={styles.btnOutline}
                  onClick={() => setRescheduleTarget(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
