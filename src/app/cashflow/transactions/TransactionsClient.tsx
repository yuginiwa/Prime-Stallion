'use client';

import { useActionState, useMemo, useState, useTransition } from 'react';
import {
  PAYMENT_METHOD_LABELS,
  formatPhp,
  type AccountRow,
  type CategoryRow,
  type ProjectRow,
  type TransactionRow,
  type TxnType,
  type UserRole,
} from '@/domain/cashflow';
import {
  createTransactionAction,
  markTransactionClearedAction,
  voidTransactionAction,
  type ActionResult,
} from '../actions';
import styles from '../cashflow.module.css';

const initialResult: ActionResult = { ok: false, message: '' };

export function TransactionsClient({
  role,
  accounts,
  projects,
  categories,
  transactions,
  todayIso,
  initialNewOpen,
  initialProjectId,
  initialStatus,
}: {
  role: UserRole;
  accounts: AccountRow[];
  projects: ProjectRow[];
  categories: CategoryRow[];
  transactions: TransactionRow[];
  todayIso: string;
  initialNewOpen: boolean;
  initialProjectId: string;
  initialStatus: string;
}) {
  const canWrite = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';

  const [drawerOpen, setDrawerOpen] = useState(initialNewOpen && canWrite);
  const [txnType, setTxnType] = useState<TxnType>('outflow');
  const [voidTarget, setVoidTarget] = useState<TransactionRow | null>(null);
  const [clearFeedback, setClearFeedback] = useState('');
  const [isClearing, startClear] = useTransition();

  // Filters
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState(initialStatus || 'all');
  const [filterProject, setFilterProject] = useState(initialProjectId || 'all');
  const [filterAccount, setFilterAccount] = useState('all');

  const [createState, createFormAction, createPending] = useActionState(
    createTransactionAction,
    initialResult,
  );
  const [voidState, voidFormAction, voidPending] = useActionState(
    voidTransactionAction,
    initialResult,
  );

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const activeAccounts = accounts.filter((a) => !a.is_archived);
  const visibleCategories = categories.filter((c) => c.kind === txnType);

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
      return [t.description, t.counterparty, t.reference_no, projName, catName, t.txn_date]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [transactions, search, filterType, filterStatus, filterProject, filterAccount, projectMap, categoryMap]);

  const totals = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const t of filtered) {
      if (t.status === 'void' || t.txn_type === 'transfer') continue;
      if (t.txn_type === 'inflow') inflow += t.amount_cents;
      else outflow += t.amount_cents;
    }
    return { inflow, outflow, net: inflow - outflow };
  }, [filtered]);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Transactions Ledger</h1>
          <p className={styles.pageSub}>
            Showing {filtered.length} entries · Filtered Inflow{' '}
            <strong className={styles.positive}>{formatPhp(totals.inflow)}</strong> · Outflow{' '}
            <strong className={styles.negative}>{formatPhp(totals.outflow)}</strong> · Net{' '}
            <strong>{formatPhp(totals.net, { signed: true })}</strong>
          </p>
        </div>
        <div className={styles.filters}>
          {canWrite && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => setDrawerOpen(true)}
            >
              + Record Entry
            </button>
          )}
          <a href="/api/cashflow/export" className={styles.btnOutline}>
            Download CSV
          </a>
        </div>
      </div>

      {clearFeedback && (
        <div className={styles.statusOk} role="status">
          {clearFeedback}
        </div>
      )}

      {createState.message && (
        <div className={createState.ok ? styles.statusOk : styles.statusErr} role="status">
          {createState.message}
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
                <th>Date</th>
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

                  return (
                    <tr key={t.id} className={t.status === 'void' ? styles.rowVoid : undefined}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <strong>{t.txn_date}</strong>
                        {t.due_date && (
                          <div className={styles.kpiHint}>Due {t.due_date}</div>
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
                          {t.receipt_path && (
                            <a
                              href={`/api/cashflow/receipts/${t.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className={`${styles.btnOutline} ${styles.btnSmall}`}
                            >
                              Receipt ↗
                            </a>
                          )}
                          {canWrite && t.status === 'pending' && (
                            <button
                              type="button"
                              className={`${styles.btnDark} ${styles.btnSmall}`}
                              disabled={isClearing}
                              onClick={() => {
                                startClear(async () => {
                                  const res = await markTransactionClearedAction(t.id);
                                  setClearFeedback(res.message);
                                });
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

      {drawerOpen && canWrite && (
        <div
          className={styles.drawerBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-entry-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className={styles.drawer}>
            <div className={styles.panelHead}>
              <h2 id="record-entry-title">Record Cash Flow Entry</h2>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() => setDrawerOpen(false)}
              >
                Close
              </button>
            </div>

            {activeAccounts.length === 0 ? (
              <p className={styles.statusErr}>
                Create at least one account (e.g. Bank or Petty Cash) in the Accounts tab before recording entries.
              </p>
            ) : (
              <form action={createFormAction} style={{ display: 'grid', gap: '16px' }}>
                <input type="hidden" name="txn_type" value={txnType} />

                <div className={styles.typeToggle} role="group" aria-label="Entry type">
                  {(['outflow', 'inflow', 'transfer'] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      className={`${styles.typeBtn} ${txnType === kind ? styles.typeBtnActive : ''}`}
                      onClick={() => setTxnType(kind)}
                    >
                      {kind === 'outflow' ? 'Outflow' : kind === 'inflow' ? 'Inflow' : 'Transfer'}
                    </button>
                  ))}
                </div>

                <div className={styles.fieldGrid}>
                  <label className={styles.field}>
                    Amount (PHP)
                    <input
                      name="amount"
                      type="text"
                      inputMode="decimal"
                      required
                      placeholder="e.g. 45,000.00"
                    />
                  </label>

                  <label className={styles.field}>
                    Status
                    <select name="status" defaultValue="cleared">
                      <option value="cleared">Cleared (Cash Moved)</option>
                      <option value="pending">Pending (Billing / PDC)</option>
                    </select>
                  </label>

                  <label className={styles.field}>
                    Transaction Date
                    <input name="txn_date" type="date" required defaultValue={todayIso} />
                  </label>

                  <label className={styles.field}>
                    Due / PDC Maturity (Optional)
                    <input name="due_date" type="date" />
                  </label>

                  <label className={styles.field}>
                    {txnType === 'transfer' ? 'From Account' : 'Account'}
                    <select name="account_id" required defaultValue={activeAccounts[0]?.id ?? ''}>
                      {activeAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  {txnType === 'transfer' ? (
                    <label className={styles.field}>
                      To Account
                      <select
                        name="counterpart_account_id"
                        required
                        defaultValue={activeAccounts[1]?.id ?? ''}
                      >
                        <option value="">Choose destination</option>
                        {activeAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className={styles.field}>
                      Category
                      <select name="category_id" required defaultValue={visibleCategories[0]?.id ?? ''}>
                        {visibleCategories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {txnType !== 'transfer' && (
                    <label className={styles.field}>
                      Project / Cost Center
                      <select name="project_id" defaultValue={projects[0]?.id ?? ''}>
                        <option value="">None / General</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} · {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label className={styles.field}>
                    Payment Method
                    <select name="payment_method" defaultValue="bank_transfer">
                      {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className={styles.field}>
                    Client / Supplier / Payee
                    <input
                      name="counterparty"
                      type="text"
                      maxLength={160}
                      placeholder="e.g. Wilcon Depot, Client Name"
                    />
                  </label>

                  <label className={styles.field}>
                    OR # / Check # / Reference
                    <input
                      name="reference_no"
                      type="text"
                      maxLength={80}
                      placeholder="e.g. OR-1042, BDO-00921"
                    />
                  </label>

                  <label className={`${styles.field} ${styles.fieldFull}`}>
                    Description
                    <textarea
                      name="description"
                      rows={2}
                      required
                      maxLength={500}
                      placeholder="e.g. 2nd progress billing, 40 bags cement & steel bars, weekly site payroll"
                    />
                  </label>

                  <label className={`${styles.field} ${styles.fieldFull}`}>
                    Receipt / Voucher Attachment (Private · JPEG, PNG, WebP, PDF · max 5 MB)
                    <input
                      name="receipt"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                    />
                  </label>
                </div>

                <div className={styles.filters}>
                  <button type="submit" className={styles.btnPrimary} disabled={createPending}>
                    {createPending ? 'Saving…' : 'Save Entry'}
                  </button>
                  <button
                    type="button"
                    className={styles.btnOutline}
                    onClick={() => setDrawerOpen(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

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
              cash balances while preserving the audit trail.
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
