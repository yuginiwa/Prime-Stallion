'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useState } from 'react';
import {
  OPEN_ITEM_KIND_LABELS,
  formatPhp,
  formatPhpCompact,
  formatShortDate,
  type AccountBalance,
  type CategoryRow,
  type OpenItemSummary,
  type ProjectAccountRow,
  type ProjectCashPosition,
  type ProjectRow,
  type TransactionDraftRow,
  type TransactionRow,
  type UserRole,
} from '@/domain/cashflow';
import {
  createOpenItemAction,
  releaseRetentionAction,
  rescheduleExpectedDateAction,
  toggleArchiveProjectAction,
  type ActionResult,
} from '../../actions';
import { RecordEntryDrawer, type EntryDrawerPreset } from '../../RecordEntryDrawer';
import styles from '../../cashflow.module.css';

const initialResult: ActionResult = { ok: false, message: '' };

export function ProjectWorkspaceClient({
  role,
  project,
  allProjects,
  accounts,
  categories,
  projectAccounts,
  projectOpenItems,
  projectTransactions,
  allTransactions,
  drafts,
  todayIso,
  linkedPmProjectId = null,
}: {
  role: UserRole;
  project: ProjectCashPosition;
  allProjects: ProjectRow[];
  accounts: AccountBalance[];
  categories: CategoryRow[];
  projectAccounts: ProjectAccountRow[];
  projectOpenItems: OpenItemSummary[];
  projectTransactions: TransactionRow[];
  allTransactions: TransactionRow[];
  drafts: TransactionDraftRow[];
  todayIso: string;
  linkedPmProjectId?: string | null;
}) {
  const router = useRouter();
  const canWrite = (role === 'admin' || role === 'encoder') && !project.is_archived;
  const isAdmin = role === 'admin';
  const canRemoveProject =
    isAdmin && !project.is_archived && project.code.toUpperCase() !== 'PS-OVERHEAD';

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPreset, setDrawerPreset] = useState<EntryDrawerPreset | undefined>(undefined);
  const [showAddBilling, setShowAddBilling] = useState(false);
  const [showRemoveModal, setShowRemoveModal] = useState(false);
  const [releaseItem, setReleaseItem] = useState<OpenItemSummary | null>(null);
  const [rescheduleItem, setRescheduleItem] = useState<OpenItemSummary | null>(null);

  const [billingState, billingAction, billingPending] = useActionState(
    createOpenItemAction,
    initialResult,
  );
  const [releaseState, releaseAction, releasePending] = useActionState(
    releaseRetentionAction,
    initialResult,
  );
  const [rescheduleState, rescheduleAction, reschedulePending] = useActionState(
    rescheduleExpectedDateAction,
    initialResult,
  );
  const [archiveState, archiveAction, archivePending] = useActionState(
    toggleArchiveProjectAction,
    initialResult,
  );

  // Contract breakdown bar widths (Mockup Page 4)
  const contractDenom = Math.max(
    1,
    project.approvedContractCents,
    project.collectedCents +
      project.outstandingCollectibleCents +
      project.retentionOutstandingCents,
  );
  const pctCollectedBar = (project.collectedCents / contractDenom) * 100;
  const pctDueBar = (project.outstandingCollectibleCents / contractDenom) * 100;
  const pctRetBar = (project.retentionOutstandingCents / contractDenom) * 100;

  // Cost budget bar widths (Mockup Page 4)
  const budgetDenom = Math.max(
    1,
    project.approvedBudgetCents,
    project.spentCents + project.unpaidCommitmentsCents,
  );
  const pctPaidBar = (project.spentCents / budgetDenom) * 100;
  const pctCommittedBar = (project.unpaidCommitmentsCents / budgetDenom) * 100;
  const isOverBudget =
    project.uncommittedBudgetCents !== null && project.uncommittedBudgetCents < 0;

  const activeOpenItems = projectOpenItems.filter(
    (item) => item.remainingCents > 0 || item.retentionOutstandingCents > 0,
  );
  const receiptTransactions = projectTransactions.filter(
    (t) => t.receipt_path && t.status !== 'void',
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link href="/cashflow/projects" className={styles.attentionAction} style={{ display: 'inline-block', marginBottom: '6px' }}>
            ‹ All projects
          </Link>
          <h1>{project.name}</h1>
          <p className={styles.pageSub}>
            {project.code}
            {project.location ? ` / ${project.location}` : ''} · Project to date ·{' '}
            {formatShortDate(todayIso)} {todayIso.slice(0, 4)}
          </p>
        </div>

        <div className={styles.filters}>
          {linkedPmProjectId && (
            <Link href={`/pm/${linkedPmProjectId}`} className={styles.btnOutline}>
              View operations ›
            </Link>
          )}
          <Link
            href={`/cashflow/transactions?project=${project.id}`}
            className={styles.btnOutline}
          >
            View ledger
          </Link>
          <Link
            href={`/cashflow/receipts?project=${project.id}`}
            className={styles.btnOutline}
          >
            Financial receipts
          </Link>
          {canWrite && (
            <button
              type="button"
              className={styles.btnOutline}
              onClick={() => setShowAddBilling(true)}
            >
              + Add billing / bill
            </button>
          )}
          {canWrite && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => {
                setDrawerPreset({ projectId: project.id, startStep: 1 });
                setDrawerOpen(true);
              }}
            >
              + Record entry
            </button>
          )}
          {canRemoveProject && (
            <button
              type="button"
              className={styles.btnDanger}
              onClick={() => setShowRemoveModal(true)}
            >
              Remove project
            </button>
          )}
        </div>
      </div>

      {project.is_archived && (
        <div
          className={styles.alertBanner}
          role="status"
          style={{
            background: '#fef7e6',
            borderColor: '#e5c782',
            color: '#6b4700',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div>
            <strong>This project is hidden (soft-deleted) from active views.</strong>{' '}
            {project.archive_reason ? `Reason: ${project.archive_reason}. ` : ''}
            Historical transactions and reports remain preserved in the database.
          </div>
          {isAdmin && (
            <form action={archiveAction}>
              <input type="hidden" name="id" value={project.id} />
              <input type="hidden" name="archive" value="false" />
              <button type="submit" className={styles.btnPrimary} disabled={archivePending}>
                {archivePending ? 'Restoring…' : 'Restore project'}
              </button>
            </form>
          )}
        </div>
      )}

      {archiveState.message && (
        <div className={archiveState.ok ? styles.statusOk : styles.statusErr} role="status">
          {archiveState.message}
        </div>
      )}

      {billingState.message && (
        <div className={billingState.ok ? styles.statusOk : styles.statusErr} role="status">
          {billingState.message}
        </div>
      )}
      {releaseState.message && (
        <div className={releaseState.ok ? styles.statusOk : styles.statusErr} role="status">
          {releaseState.message}
        </div>
      )}
      {rescheduleState.message && (
        <div className={rescheduleState.ok ? styles.statusOk : styles.statusErr} role="status">
          {rescheduleState.message}
        </div>
      )}

      {/* Row 1: 4 Project KPI Cards (Mockup Page 4) */}
      <section className={styles.kpiGrid} aria-label="Project financial summary">
        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Client payments</span>
          <strong className={`${styles.kpiValue} ${styles.positive}`}>
            {formatPhp(project.collectedCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>
            {project.collectionPct !== null
              ? `${project.collectionPct}% of the ${formatPhpCompact(project.approvedContractCents)} contract`
              : 'Contract value not set'}
          </span>
          {project.financingInflowCents > 0 && (
            <span className={styles.kpiHint}>
              Owner capital (separate): {formatPhp(project.financingInflowCents, { wholeOnly: true })}
            </span>
          )}
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Expenses paid</span>
          <strong className={styles.kpiValue}>
            {formatPhp(project.spentCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>Cleared project expenses</span>
        </article>

        <article className={`${styles.kpiCard} ${styles.kpiCardDark}`}>
          <span className={styles.kpiLabel}>Net project cash flow</span>
          <strong className={styles.kpiValue}>
            {formatPhp(project.netCashCents, { signed: true, wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>Client payments less expenses (not profit)</span>
        </article>

        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Site cash on hand</span>
          <strong className={styles.kpiValue}>
            {project.siteWalletNames.length > 0
              ? formatPhp(project.siteCashCents, { wholeOnly: true })
              : 'Not set'}
          </strong>
          <span className={styles.kpiHint}>
            {project.siteWalletNames.length > 0
              ? `${project.siteWalletNames.join(', ')} only`
              : 'No dedicated site wallet (shared bank stays in company view)'}
          </span>
        </article>
      </section>

      {/* Row 2: Contract Breakdown & Cost Budget Segmented Bars (Mockup Page 4) */}
      <div className={styles.twoColEven}>
        <section className={styles.panel} aria-labelledby="contract-breakdown-heading">
          <div className={styles.panelHead}>
            <h2 id="contract-breakdown-heading">Contract breakdown</h2>
            <strong style={{ fontSize: '1.15rem', fontVariantNumeric: 'tabular-nums' }}>
              {project.approvedContractCents > 0
                ? formatPhp(project.approvedContractCents, { wholeOnly: true })
                : 'Not set'}
            </strong>
          </div>

          <div className={styles.segBar} aria-hidden="true">
            {pctCollectedBar > 0 && (
              <div className={styles.segFillGreen} style={{ width: `${Math.min(100, pctCollectedBar)}%` }} />
            )}
            {pctDueBar > 0 && (
              <div className={styles.segFillGold} style={{ width: `${Math.min(100, pctDueBar)}%` }} />
            )}
            {pctRetBar > 0 && (
              <div className={styles.segFillSlate} style={{ width: `${Math.min(100, pctRetBar)}%` }} />
            )}
          </div>

          <div className={styles.breakdownList}>
            <div className={styles.breakdownRow}>
              <span className={styles.breakdownLeft}>
                <span className={styles.swatch} style={{ background: '#146c43' }} />
                Client payments received
              </span>
              <strong>{formatPhp(project.collectedCents, { wholeOnly: true })}</strong>
            </div>
            <div className={styles.breakdownRow}>
              <span className={styles.breakdownLeft}>
                <span className={styles.swatch} style={{ background: '#dfbd77' }} />
                Billed and still due
              </span>
              <strong>{formatPhp(project.outstandingCollectibleCents, { wholeOnly: true })}</strong>
            </div>
            <div className={styles.breakdownRow}>
              <span className={styles.breakdownLeft}>
                <span className={styles.swatch} style={{ background: '#26486e' }} />
                Retention withheld to date
              </span>
              <strong>{formatPhp(project.retentionOutstandingCents, { wholeOnly: true })}</strong>
            </div>
            <div className={styles.breakdownRow}>
              <span className={styles.breakdownLeft}>
                <span className={styles.swatch} style={{ background: '#c9c6bc' }} />
                Remaining to bill
              </span>
              <strong>
                {project.remainingToBillCents !== null
                  ? formatPhp(project.remainingToBillCents, { wholeOnly: true })
                  : 'Not set'}
              </strong>
            </div>
          </div>
        </section>

        <section className={styles.panel} aria-labelledby="cost-budget-heading">
          <div className={styles.panelHead}>
            <h2 id="cost-budget-heading">Cost budget</h2>
            <strong style={{ fontSize: '1.15rem', fontVariantNumeric: 'tabular-nums' }}>
              {project.approvedBudgetCents > 0
                ? formatPhp(project.approvedBudgetCents, { wholeOnly: true })
                : 'Not set'}
            </strong>
          </div>

          <div className={styles.segBar} aria-hidden="true">
            {pctPaidBar > 0 && (
              <div
                className={isOverBudget ? styles.segFillWarn : styles.segFillInk}
                style={{ width: `${Math.min(100, pctPaidBar)}%` }}
              />
            )}
            {pctCommittedBar > 0 && (
              <div className={styles.segFillGold} style={{ width: `${Math.min(100, pctCommittedBar)}%` }} />
            )}
          </div>

          <div className={styles.breakdownList}>
            <div className={styles.breakdownRow}>
              <span className={styles.breakdownLeft}>
                <span className={styles.swatch} style={{ background: '#111210' }} />
                Paid to date
              </span>
              <strong>{formatPhp(project.spentCents, { wholeOnly: true })}</strong>
            </div>
            <div className={styles.breakdownRow}>
              <span className={styles.breakdownLeft}>
                <span className={styles.swatch} style={{ background: '#dfbd77' }} />
                Unpaid commitments
              </span>
              <strong>
                {project.hasCommitmentsTracked
                  ? formatPhp(project.unpaidCommitmentsCents, { wholeOnly: true })
                  : 'Not tracked'}
              </strong>
            </div>
            <div className={styles.breakdownRow}>
              <span className={styles.breakdownLeft}>
                <span className={styles.swatch} style={{ background: '#c9c6bc' }} />
                Uncommitted budget
              </span>
              <strong className={isOverBudget ? styles.negative : undefined}>
                {project.uncommittedBudgetCents !== null
                  ? formatPhp(project.uncommittedBudgetCents, { wholeOnly: true })
                  : 'Not set'}
              </strong>
            </div>
          </div>

          <p className={styles.kpiHint}>
            {project.budgetUsedPct !== null
              ? `${project.budgetUsedPct}% of the budget is paid or committed.`
              : 'Set an approved cost budget to track budget utilization.'}
          </p>
        </section>
      </div>

      {/* Row 3: Open Items & Partial Settlements (Mockup Page 4) */}
      <section className={styles.panel} aria-labelledby="open-items-heading">
        <div className={styles.panelHead}>
          <h2 id="open-items-heading">Open items</h2>
          <Link
            href={`/cashflow/transactions?project=${project.id}&status=pending`}
            className={styles.attentionAction}
          >
            View schedule ›
          </Link>
        </div>

        {activeOpenItems.length === 0 ? (
          <p className={styles.kpiHint}>
            No open client billings or unpaid supplier commitments yet. Click{' '}
            <strong>+ Add billing / bill</strong> to track partial payments, retention, and daily
            forecast impact.
          </p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Due date</th>
                  <th className={styles.num}>Amount</th>
                  <th className={styles.num}>Settled</th>
                  <th className={styles.num}>Still due</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {activeOpenItems.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.title}</strong>
                      <div className={styles.kpiHint}>
                        {OPEN_ITEM_KIND_LABELS[item.item_kind]}
                        {item.counterparty ? ` · ${item.counterparty}` : ''}
                        {item.retentionOutstandingCents > 0
                          ? ` · Retention held: ${formatPhp(item.retentionOutstandingCents, { wholeOnly: true })}`
                          : ''}
                      </div>
                      {item.settlements.length > 0 && (
                        <details style={{ marginTop: '4px', fontSize: '0.8rem', borderBottom: 0 }}>
                          <summary style={{ fontSize: '0.78rem', padding: '2px 0', fontFamily: 'inherit' }}>
                            Payment history ({item.settlements.length})
                          </summary>
                          <div style={{ paddingTop: '4px', color: 'var(--quiet)' }}>
                            {item.settlements.map((s) => (
                              <div key={s.id}>
                                {s.clearedDate}: {formatPhp(s.allocated_cents)}
                                {s.referenceNo ? ` (${s.referenceNo})` : ''}
                              </div>
                            ))}
                          </div>
                        </details>
                      )}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <strong>{item.due_date}</strong>
                      {item.expected_date && (
                        <div className={styles.kpiHint}>Expected {item.expected_date}</div>
                      )}
                    </td>
                    <td className={styles.num}>
                      {formatPhp(item.gross_amount_cents, { wholeOnly: true })}
                    </td>
                    <td className={styles.num}>
                      {formatPhp(item.settledCents, { wholeOnly: true })}
                    </td>
                    <td
                      className={`${styles.num} ${
                        item.direction === 'receivable' ? styles.positive : styles.negative
                      }`}
                    >
                      <strong>{formatPhp(item.remainingCents, { wholeOnly: true })}</strong>
                    </td>
                    <td>
                      <div className={styles.filters}>
                        {canWrite && item.remainingCents > 0 && (
                          <button
                            type="button"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            onClick={() => {
                              setDrawerPreset({
                                txnType: item.direction === 'receivable' ? 'inflow' : 'outflow',
                                projectId: project.id,
                                openItemId: item.id,
                                amountPhp: (item.remainingCents / 100).toFixed(2),
                                description: item.title,
                                counterparty: item.counterparty,
                                startStep: 2,
                              });
                              setDrawerOpen(true);
                            }}
                          >
                            {item.direction === 'receivable'
                              ? 'Record collection'
                              : 'Record payment'}
                          </button>
                        )}
                        {canWrite && item.retentionOutstandingCents > 0 && (
                          <button
                            type="button"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            onClick={() => setReleaseItem(item)}
                          >
                            Release retention
                          </button>
                        )}
                        {canWrite && item.remainingCents > 0 && (
                          <button
                            type="button"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            onClick={() => setRescheduleItem(item)}
                          >
                            Reschedule
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Row 4: Private Project Receipts & Documents */}
      {receiptTransactions.length > 0 && (
        <section className={styles.panel} aria-labelledby="project-docs-heading">
          <div className={styles.panelHead}>
            <h2 id="project-docs-heading">Project receipts &amp; vouchers</h2>
            <span className={styles.kpiHint}>Private 60-second signed links</span>
          </div>
          <ul className={styles.alertList}>
            {receiptTransactions.slice(0, 8).map((t) => (
              <li key={t.id} className={styles.alertItem}>
                <div>
                  <strong>{t.description}</strong>
                  <div className={styles.kpiHint}>
                    {t.txn_date} · {formatPhp(t.amount_cents)}
                    {t.reference_no ? ` · Ref ${t.reference_no}` : ''}
                  </div>
                </div>
                <a
                  href={`/api/cashflow/receipts/${t.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`${styles.btnOutline} ${styles.btnSmall}`}
                >
                  Open receipt ↗
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Guided 3-step Record Entry Drawer */}
      {drawerOpen && canWrite && (
        <RecordEntryDrawer
          key={`${drawerPreset?.openItemId ?? 'proj'}-${project.id}`}
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          accounts={accounts}
          projects={allProjects}
          categories={categories}
          projectAccounts={projectAccounts}
          openItems={projectOpenItems}
          transactions={allTransactions}
          drafts={drafts}
          todayIso={todayIso}
          preset={drawerPreset}
        />
      )}

      {/* Add Open Billing / Supplier Bill / Commitment Modal */}
      {showAddBilling && canWrite && (
        <div
          className={styles.drawerBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-billing-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddBilling(false);
          }}
        >
          <div className={styles.drawer}>
            <div className={styles.panelHead}>
              <h2 id="add-billing-title">Add billing, supplier bill or commitment</h2>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() => setShowAddBilling(false)}
              >
                Close
              </button>
            </div>
            <form
              action={async (fd) => {
                await billingAction(fd);
                setShowAddBilling(false);
              }}
              className={styles.fieldGrid}
            >
              <input type="hidden" name="project_id" value={project.id} />
              <label className={styles.field}>
                Direction
                <select name="direction" defaultValue="receivable">
                  <option value="receivable">Client Receivable (To collect)</option>
                  <option value="payable">Supplier / Subcon Payable (To pay)</option>
                </select>
              </label>
              <label className={styles.field}>
                Item kind
                <select name="item_kind" defaultValue="billing">
                  {Object.entries(OPEN_ITEM_KIND_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={`${styles.field} ${styles.fieldFull}`}>
                Title
                <input
                  name="title"
                  required
                  maxLength={200}
                  placeholder="e.g. Client Billing 3 or Materials · Supplier bill"
                />
              </label>
              <label className={styles.field}>
                Gross amount (PHP)
                <input name="gross_amount" inputMode="decimal" required placeholder="200,000" />
              </label>
              <label className={styles.field}>
                Retention withheld (PHP, if any)
                <input name="retention_withheld" inputMode="decimal" defaultValue="0" />
              </label>
              <label className={styles.field}>
                Contractual due date
                <input name="due_date" type="date" required defaultValue={todayIso} />
              </label>
              <label className={styles.field}>
                Counterparty
                <input name="counterparty" maxLength={160} placeholder="Client or Supplier" />
              </label>
              <label className={`${styles.field} ${styles.fieldFull}`}>
                Reference / Invoice #
                <input name="reference_no" maxLength={80} placeholder="e.g. BILL-03, PO-118" />
              </label>
              <div className={`${styles.filters} ${styles.fieldFull}`}>
                <button type="submit" className={styles.btnPrimary} disabled={billingPending}>
                  {billingPending ? 'Adding…' : 'Add to open items'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Release Retention Modal (A08) */}
      {releaseItem && canWrite && (
        <div
          className={styles.drawerBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="release-ret-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReleaseItem(null);
          }}
        >
          <div className={styles.drawer} style={{ width: 'min(100%, 420px)' }}>
            <div className={styles.panelHead}>
              <h2 id="release-ret-title">Release withheld retention</h2>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() => setReleaseItem(null)}
              >
                Close
              </button>
            </div>
            <p className={styles.kpiHint}>
              Withheld retention on <strong>{releaseItem.title}</strong>:{' '}
              <strong>{formatPhp(releaseItem.retentionOutstandingCents)}</strong>. Releasing moves
              the amount into currently collectible balance without altering cash until payment arrives.
            </p>
            <form
              action={async (fd) => {
                await releaseAction(fd);
                setReleaseItem(null);
              }}
              style={{ display: 'grid', gap: '14px' }}
            >
              <input type="hidden" name="open_item_id" value={releaseItem.id} />
              <label className={styles.field}>
                Amount to release (PHP)
                <input
                  name="release_amount"
                  inputMode="decimal"
                  required
                  defaultValue={(releaseItem.retentionOutstandingCents / 100).toFixed(2)}
                />
              </label>
              <button type="submit" className={styles.btnPrimary} disabled={releasePending}>
                {releasePending ? 'Releasing…' : 'Release into collectible'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Reschedule Expected Date Modal (A02) */}
      {rescheduleItem && canWrite && (
        <div
          className={styles.drawerBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="resched-item-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRescheduleItem(null);
          }}
        >
          <div className={styles.drawer} style={{ width: 'min(100%, 420px)' }}>
            <div className={styles.panelHead}>
              <h2 id="resched-item-title">Record revised expected date</h2>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() => setRescheduleItem(null)}
              >
                Close
              </button>
            </div>
            <p className={styles.kpiHint}>
              Original due date ({rescheduleItem.due_date}) stays preserved for overdue tracking.
            </p>
            <form
              action={async (fd) => {
                await rescheduleAction(fd);
                setRescheduleItem(null);
              }}
              style={{ display: 'grid', gap: '14px' }}
            >
              <input type="hidden" name="id" value={rescheduleItem.id} />
              <input type="hidden" name="kind" value="open_item" />
              <label className={styles.field}>
                Revised expected date
                <input
                  name="expected_date"
                  type="date"
                  required
                  defaultValue={rescheduleItem.expected_date ?? todayIso}
                />
              </label>
              <button type="submit" className={styles.btnPrimary} disabled={reschedulePending}>
                {reschedulePending ? 'Saving…' : 'Save expected date'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Soft-Delete Confirmation Modal (Admin Only) */}
      {showRemoveModal && canRemoveProject && (
        <div
          className={styles.drawerBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ws-remove-project-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowRemoveModal(false);
          }}
        >
          <div className={styles.drawer} style={{ width: 'min(100%, 440px)' }}>
            <div className={styles.panelHead}>
              <h2 id="ws-remove-project-title">Remove project from view?</h2>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() => setShowRemoveModal(false)}
              >
                Cancel
              </button>
            </div>
            <p className={styles.kpiHint}>
              <strong>{project.name}</strong> ({project.code}) will be hidden from dashboards and
              new entry forms. <strong>No database records are deleted</strong> — you can restore it
              anytime from Projects → Show removed or directly in Supabase.
            </p>
            {project.siteCashCents !== 0 && (
              <div className={styles.statusErr} role="alert">
                Dedicated site wallet still holds{' '}
                <strong>{formatPhp(project.siteCashCents)}</strong>. Transfer remaining site cash
                back to a company account before removing this project.
              </div>
            )}
            <form
              action={async (fd) => {
                await archiveAction(fd);
                setShowRemoveModal(false);
                if (project.siteCashCents === 0) {
                  router.push('/cashflow/projects');
                }
              }}
              style={{ display: 'grid', gap: '14px' }}
            >
              <input type="hidden" name="id" value={project.id} />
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
                  onClick={() => setShowRemoveModal(false)}
                >
                  Keep visible
                </button>
                <button
                  type="submit"
                  className={styles.btnDanger}
                  disabled={archivePending || project.siteCashCents !== 0}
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
