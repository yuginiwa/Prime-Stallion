'use client';

import { useActionState, useMemo, useState, useTransition } from 'react';
import {
  PAYMENT_METHOD_LABELS,
  formatPhp,
  getEffectiveClearedDate,
  type AccountBalance,
  type CategoryRow,
  type OpenItemSummary,
  type ProjectAccountRow,
  type ProjectRow,
  type TransactionDraftRow,
  type TransactionRow,
  type UserRole,
} from '@/domain/cashflow';
import {
  formatEntryRef,
  type TransactionDocumentRow,
} from '@/domain/cashflow-documents';
import {
  markTransactionClearedAction,
  voidTransactionAction,
  type ActionResult,
} from '../actions';
import { AttachDocumentsModal } from '../AttachDocumentsModal';
import { RecordEntryDrawer } from '../RecordEntryDrawer';
import styles from '../cashflow.module.css';

const initialResult: ActionResult = { ok: false, message: '' };

export function TransactionsClient({
  role,
  currentUserId,
  accounts,
  projects,
  categories,
  projectAccounts,
  openItems,
  transactions,
  documents = [],
  drafts,
  todayIso,
  initialNewOpen,
  initialProjectId,
  initialStatus,
  initialAccountId,
  initialTxnQuery = '',
}: {
  role: UserRole;
  currentUserId: string;
  accounts: AccountBalance[];
  projects: ProjectRow[];
  categories: CategoryRow[];
  projectAccounts: ProjectAccountRow[];
  openItems: OpenItemSummary[];
  transactions: TransactionRow[];
  documents?: TransactionDocumentRow[];
  drafts: TransactionDraftRow[];
  todayIso: string;
  initialNewOpen: boolean;
  initialProjectId: string;
  initialStatus: string;
  initialAccountId: string;
  initialTxnQuery?: string;
}) {
  const canWrite = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';

  const [drawerOpen, setDrawerOpen] = useState(initialNewOpen && canWrite);
  const [attachTarget, setAttachTarget] = useState<TransactionRow | null>(null);
  const [clearTarget, setClearTarget] = useState<TransactionRow | null>(null);
  const [clearDate, setClearDate] = useState<string>(todayIso);
  const [voidTarget, setVoidTarget] = useState<TransactionRow | null>(null);
  const [clearFeedback, setClearFeedback] = useState<ActionResult | null>(null);
  const [isClearing, startClear] = useTransition();

  const [search, setSearch] = useState(initialTxnQuery);
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState(initialStatus || 'all');
  const [filterProject, setFilterProject] = useState(initialProjectId || 'all');
  const [filterAccount, setFilterAccount] = useState(initialAccountId || 'all');

  const [voidState, voidFormAction, voidPending] = useActionState(
    voidTransactionAction,
    initialResult,
  );

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const docsByTxn = useMemo(() => {
    const map = new Map<string, TransactionDocumentRow[]>();
    for (const d of documents) {
      if (d.review_status === 'superseded') continue;
      const arr = map.get(d.transaction_id) ?? [];
      arr.push(d);
      map.set(d.transaction_id, arr);
    }
    return map;
  }, [documents]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (filterType !== 'all' && t.txn_type !== filterType) return false;
      if (filterStatus !== 'all' && t.status !== filterStatus) return false;
      if (filterProject !== 'all' && t.project_id !== filterProject) return false;
      if (
        filterAccount !== 'all' &&
        t.account_id !== filterAccount &&
        t.counterpart_account_id !== filterAccount
      ) {
        return false;
      }
      if (!q) return true;
      const projName = t.project_id ? projectMap.get(t.project_id)?.name ?? '' : '';
      const catName = t.category_id ? categoryMap.get(t.category_id)?.name ?? '' : '';
      return [
        t.id,
        formatEntryRef(t.entry_ref, t.id),
        t.description,
        t.counterparty,
        t.reference_no,
        projName,
        catName,
        t.txn_date,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [transactions, search, filterType, filterStatus, filterProject, filterAccount, projectMap, categoryMap]);

  const totals = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const t of filtered) {
      if (t.status !== 'cleared' || t.txn_type === 'transfer') continue;
      if (t.txn_type === 'inflow') inflow += t.amount_cents;
      else outflow += t.amount_cents;
    }
    return { inflow, outflow, net: inflow - outflow };
  }, [filtered]);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Transactions ledger</h1>
          <p className={styles.pageSub}>
            Showing {filtered.length} entries · Cleared inflow{' '}
            <strong className={styles.positive}>{formatPhp(totals.inflow)}</strong> · Cleared outflow{' '}
            <strong className={styles.negative}>{formatPhp(totals.outflow)}</strong> · Net{' '}
            <strong>{formatPhp(totals.net, { signed: true })}</strong>
            {drafts.length > 0 ? ` · ${drafts.length} saved draft${drafts.length === 1 ? '' : 's'}` : ''}
          </p>
        </div>
        <div className={styles.filters}>
          {canWrite && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => setDrawerOpen(true)}
            >
              + Record entry
            </button>
          )}
          <a
            href={`/api/cashflow/export${filterProject !== 'all' ? `?project=${filterProject}` : ''}`}
            className={styles.btnOutline}
          >
            Download CSV
          </a>
        </div>
      </div>

      {clearFeedback && (
        <div className={clearFeedback.ok ? styles.statusOk : styles.statusErr} role="status">
          {clearFeedback.message}
        </div>
      )}

      {voidState.message && (
        <div className={voidState.ok ? styles.statusOk : styles.statusErr} role="status">
          {voidState.message}
        </div>
      )}

      <section className={styles.panel} aria-label="Filter transactions">
        <div className={styles.filters}>
          <input
            type="search"
            className={styles.input}
            placeholder="Search description, supplier, OR#..."
            aria-label="Search transactions"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ flex: '1 1 220px' }}
          />
          <select
            className={styles.select}
            aria-label="Filter by transaction type"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
          >
            <option value="all">All types</option>
            <option value="inflow">Inflows</option>
            <option value="outflow">Outflows</option>
            <option value="transfer">Transfers</option>
          </select>
          <select
            className={styles.select}
            aria-label="Filter by status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
          >
            <option value="all">All statuses</option>
            <option value="cleared">Cleared</option>
            <option value="pending">Pending / PDC</option>
            <option value="void">Voided</option>
          </select>
          <select
            className={styles.select}
            aria-label="Filter by project"
            value={filterProject}
            onChange={(e) => setFilterProject(e.target.value)}
          >
            <option value="all">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name}
                {p.is_archived ? ' (Removed)' : ''}
              </option>
            ))}
          </select>
          <select
            className={styles.select}
            aria-label="Filter by account"
            value={filterAccount}
            onChange={(e) => setFilterAccount(e.target.value)}
          >
            <option value="all">All accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Dates (Manila)</th>
                <th>Type</th>
                <th>Project &amp; Category</th>
                <th>Details &amp; Counterparty</th>
                <th>Account / Method</th>
                <th>Status</th>
                <th className={styles.num}>Amount</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '32px' }}>
                    No matching transactions found.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => {
                  const proj = t.project_id ? projectMap.get(t.project_id) : null;
                  const cat = t.category_id ? categoryMap.get(t.category_id) : null;
                  const srcAcc = accountMap.get(t.account_id);
                  const dstAcc = t.counterpart_account_id
                    ? accountMap.get(t.counterpart_account_id)
                    : null;
                  const canClearThis =
                    t.status === 'pending' &&
                    (isAdmin || (role === 'encoder' && t.created_by === currentUserId));

                  return (
                    <tr key={t.id} className={t.status === 'void' ? styles.rowVoid : undefined}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <strong>
                          {t.status === 'cleared' ? getEffectiveClearedDate(t) : t.txn_date}
                        </strong>
                        {t.status === 'cleared' && t.cleared_date && t.cleared_date !== t.txn_date && (
                          <div className={styles.kpiHint}>Entry {t.txn_date}</div>
                        )}
                        {t.status === 'pending' && t.due_date && (
                          <div className={styles.kpiHint}>Due {t.due_date}</div>
                        )}
                        {t.expected_date && (
                          <div className={styles.kpiHint}>Rev. {t.expected_date}</div>
                        )}
                      </td>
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
                          {t.txn_type === 'transfer'
                            ? 'Internal Transfer'
                            : proj
                              ? proj.name
                              : 'Unassigned'}
                        </strong>
                        {cat && <div className={styles.kpiHint}>{cat.name}</div>}
                      </td>
                      <td>
                        <div>{t.description}</div>
                        <div className={styles.kpiHint}>
                          {[t.counterparty, t.reference_no ? `Ref: ${t.reference_no}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                        {t.void_reason && (
                          <div className={styles.kpiHint}>Void reason: {t.void_reason}</div>
                        )}
                      </td>
                      <td>
                        <div>
                          {srcAcc?.name ?? '—'}
                          {dstAcc ? ` → ${dstAcc.name}` : ''}
                        </div>
                        <div className={styles.kpiHint}>
                          {PAYMENT_METHOD_LABELS[t.payment_method]}
                        </div>
                      </td>
                      <td>
                        <span
                          className={`${styles.badge} ${
                            t.status === 'cleared'
                              ? styles.badgeCleared
                              : t.status === 'pending'
                                ? styles.badgePending
                                : styles.badgeVoid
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
                      <td>
                        <div className={styles.filters}>
                          {(() => {
                            const txnDocs = docsByTxn.get(t.id) ?? [];
                            const totalDocs =
                              txnDocs.length > 0 ? txnDocs.length : t.receipt_path ? 1 : 0;
                            if (canWrite) {
                              return (
                                <button
                                  type="button"
                                  className={`${styles.btnOutline} ${styles.btnSmall}`}
                                  onClick={() => setAttachTarget(t)}
                                >
                                  {totalDocs > 0 ? `Documents (${totalDocs})` : '+ Add proof'}
                                </button>
                              );
                            }
                            if (totalDocs > 0) {
                              return (
                                <a
                                  href={`/cashflow/receipts?q=${encodeURIComponent(formatEntryRef(t.entry_ref, t.id))}`}
                                  className={`${styles.btnOutline} ${styles.btnSmall}`}
                                >
                                  Documents ({totalDocs})
                                </a>
                              );
                            }
                            return null;
                          })()}
                          {canClearThis && (
                            <button
                              type="button"
                              className={`${styles.btnDark} ${styles.btnSmall}`}
                              disabled={isClearing}
                              onClick={() => {
                                setClearDate(todayIso);
                                setClearTarget(t);
                              }}
                            >
                              Mark Cleared
                            </button>
                          )}
                          {isAdmin && t.status !== 'void' && (
                            <button
                              type="button"
                              className={`${styles.btnDanger} ${styles.btnSmall}`}
                              onClick={() => setVoidTarget(t)}
                            >
                              Void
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

      {attachTarget && (
        <AttachDocumentsModal
          open={Boolean(attachTarget)}
          onClose={() => setAttachTarget(null)}
          transaction={attachTarget}
          projectName={
            attachTarget.project_id
              ? projectMap.get(attachTarget.project_id)?.name ?? 'Project'
              : 'Company Transfer / General'
          }
          projectCode={
            attachTarget.project_id ? projectMap.get(attachTarget.project_id)?.code ?? null : null
          }
          accountName={accountMap.get(attachTarget.account_id)?.name ?? 'Account'}
          categoryName={
            attachTarget.category_id ? categoryMap.get(attachTarget.category_id)?.name ?? '' : ''
          }
          existingDocs={documents.filter((d) => d.transaction_id === attachTarget.id)}
        />
      )}

      {drawerOpen && canWrite && (
        <RecordEntryDrawer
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
          preset={
            filterProject !== 'all'
              ? { projectId: filterProject, startStep: 1 }
              : undefined
          }
        />
      )}

      {/* Confirm Actual Clearing Date Modal (A09 — never auto-clear checks) */}
      {clearTarget && (
        <div
          className={styles.drawerBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-date-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setClearTarget(null);
          }}
        >
          <div className={styles.drawer} style={{ width: 'min(100%, 420px)' }}>
            <div className={styles.panelHead}>
              <h2 id="clear-date-title">Confirm actual clearing</h2>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() => setClearTarget(null)}
              >
                Close
              </button>
            </div>
            <p className={styles.kpiHint}>
              Confirm the Manila date when <strong>{formatPhp(clearTarget.amount_cents)}</strong> (
              {clearTarget.description}) actually cleared the bank or wallet. Reports group cleared
              cash by this clearing date.
            </p>
            <label className={styles.field}>
              Actual clearing date
              <input
                type="date"
                value={clearDate}
                onChange={(e) => setClearDate(e.target.value)}
              />
            </label>
            <div className={styles.filters}>
              <button
                type="button"
                className={styles.btnPrimary}
                disabled={isClearing}
                onClick={() => {
                  const targetId = clearTarget.id;
                  startClear(async () => {
                    const res = await markTransactionClearedAction(targetId, clearDate);
                    setClearFeedback(res);
                    setClearTarget(null);
                  });
                }}
              >
                {isClearing ? 'Updating…' : 'Confirm Cleared'}
              </button>
              <button
                type="button"
                className={styles.btnOutline}
                onClick={() => setClearTarget(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Void Dialog */}
      {voidTarget && isAdmin && (
        <div
          className={styles.drawerBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="void-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVoidTarget(null);
          }}
        >
          <div className={styles.drawer} style={{ width: 'min(100%, 440px)' }}>
            <div className={styles.panelHead}>
              <h2 id="void-title">Void Transaction</h2>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() => setVoidTarget(null)}
              >
                Close
              </button>
            </div>
            <p className={styles.kpiHint}>
              Transactions are never deleted. Voiding excludes{' '}
              <strong>{formatPhp(voidTarget.amount_cents)}</strong> ({voidTarget.description}) from
              cash balances and automatically reverses any settlement allocation.
            </p>
            <form
              action={async (fd) => {
                await voidFormAction(fd);
                setVoidTarget(null);
              }}
              style={{ display: 'grid', gap: '14px' }}
            >
              <input type="hidden" name="id" value={voidTarget.id} />
              <label className={styles.field}>
                Mandatory void reason
                <textarea
                  name="void_reason"
                  rows={3}
                  required
                  minLength={3}
                  maxLength={300}
                  placeholder="e.g. Duplicate entry, cancelled check #00921"
                />
              </label>
              <div className={styles.filters}>
                <button type="submit" className={styles.btnDanger} disabled={voidPending}>
                  {voidPending ? 'Voiding…' : 'Confirm Void'}
                </button>
                <button
                  type="button"
                  className={styles.btnOutline}
                  onClick={() => setVoidTarget(null)}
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
