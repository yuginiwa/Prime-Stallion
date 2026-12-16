'use client';

import Link from 'next/link';
import { useActionState, useMemo, useState, useTransition } from 'react';
import {
  ACCOUNT_TYPE_LABELS,
  formatPhp,
  type AccountBalance,
  type ProjectRow,
  type UserRole,
  type WalletRequestRow,
} from '@/domain/cashflow';
import {
  createAccountAction,
  decideWalletRequestAction,
  toggleArchiveAccountAction,
  type ActionResult,
} from '../actions';
import styles from '../cashflow.module.css';

const initialResult: ActionResult = { ok: false, message: '' };

export function AccountsClient({
  role,
  currentUserId,
  accounts,
  projects,
  walletRequests,
  todayIso,
}: {
  role: UserRole;
  currentUserId: string;
  accounts: AccountBalance[];
  projects: ProjectRow[];
  walletRequests: WalletRequestRow[];
  todayIso: string;
}) {
  const isAdmin = role === 'admin';
  const [showForm, setShowForm] = useState(false);
  const [archiveFeedback, setArchiveFeedback] = useState<{
    ok: boolean;
    message: string;
    blockedAccountId?: string;
    blockedAccountName?: string;
    hasPending?: boolean;
  } | null>(null);
  const [isUpdating, startUpdate] = useTransition();

  const [createState, createFormAction, createPending] = useActionState(
    createAccountAction,
    initialResult,
  );
  const [decisionState, decisionFormAction, decisionPending] = useActionState(
    decideWalletRequestAction,
    initialResult,
  );

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const visibleRequests = useMemo(() => {
    if (isAdmin) return walletRequests;
    return walletRequests.filter((r) => r.requested_by === currentUserId);
  }, [walletRequests, isAdmin, currentUserId]);

  const pendingRequestCount = visibleRequests.filter((r) => r.status === 'pending').length;

  const totalActive = accounts
    .filter((a) => !a.is_archived && a.account_type !== 'retention')
    .reduce((sum, a) => sum + a.balanceCents, 0);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Accounts &amp; Fund Wallets</h1>
          <p className={styles.pageSub}>
            Combined unrestricted cleared balance across{' '}
            {accounts.filter((a) => !a.is_archived && a.account_type !== 'retention').length} active
            accounts: <strong>{formatPhp(totalActive)}</strong>
          </p>
        </div>
        <div className={styles.filters}>
          <Link href="/cashflow/transactions?new=1" className={styles.btnOutline}>
            Record Transfer ↗
          </Link>
          {isAdmin && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => setShowForm((v) => !v)}
            >
              {showForm ? 'Close Form' : '+ Add Account'}
            </button>
          )}
        </div>
      </div>

      {createState.message && (
        <div className={createState.ok ? styles.statusOk : styles.statusErr} role="status">
          {createState.message}
        </div>
      )}
      {decisionState.message && (
        <div className={decisionState.ok ? styles.statusOk : styles.statusErr} role="status">
          {decisionState.message}
        </div>
      )}
      {archiveFeedback && (
        <div
          className={archiveFeedback.ok ? styles.statusOk : styles.statusErr}
          role="status"
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px', justifyContent: 'space-between' }}
        >
          <span>{archiveFeedback.message}</span>
          {!archiveFeedback.ok && archiveFeedback.blockedAccountId && (
            <Link
              href={
                archiveFeedback.hasPending
                  ? `/cashflow/transactions?account=${archiveFeedback.blockedAccountId}&status=pending`
                  : `/cashflow/transactions?account=${archiveFeedback.blockedAccountId}`
              }
              className={`${styles.btnOutline} ${styles.btnSmall}`}
            >
              Inspect {archiveFeedback.blockedAccountName} entries ›
            </Link>
          )}
        </div>
      )}

      {showForm && isAdmin && (
        <section className={styles.panel} aria-labelledby="new-account-title">
          <h2 id="new-account-title">Add Company Account or Dedicated Site Wallet</h2>
          <form action={createFormAction} className={styles.fieldGrid}>
            <label className={styles.field}>
              Account Name
              <input name="name" required maxLength={120} placeholder="e.g. BDO Corporate Checking" />
            </label>
            <label className={styles.field}>
              Account Type
              <select name="account_type" defaultValue="bank">
                {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              Last 4 Digits (Optional — never enter full account #)
              <input name="account_last4" maxLength={4} pattern="[0-9]{4}" placeholder="1234" />
            </label>
            <label className={styles.field}>
              Opening Balance (PHP)
              <input name="opening_balance" inputMode="decimal" required defaultValue="0" />
            </label>
            <label className={styles.field}>
              Opening Balance Date
              <input name="opening_date" type="date" required defaultValue={todayIso} />
            </label>
            <label className={styles.field}>
              Scope / Dedicated Project (Optional)
              <select name="dedicated_project_id" defaultValue="">
                <option value="">Shared company account</option>
                {projects
                  .filter((p) => !p.is_archived)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      Dedicated to {p.code} · {p.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className={styles.field}>
              Custodian (Optional — for site wallets)
              <input name="custodian" maxLength={120} placeholder="e.g. Engr. Marco" />
            </label>
            <div className={`${styles.filters} ${styles.fieldFull}`}>
              <button type="submit" className={styles.btnPrimary} disabled={createPending}>
                {createPending ? 'Creating…' : 'Save Account'}
              </button>
            </div>
          </form>
        </section>
      )}

      {visibleRequests.length > 0 && (
        <section className={styles.panel} aria-labelledby="wallet-requests-title">
          <div className={styles.panelHead}>
            <div>
              <h2 id="wallet-requests-title">Dedicated Site Wallet Requests</h2>
              <p className={styles.kpiHint}>
                {pendingRequestCount > 0
                  ? `${pendingRequestCount} pending request${pendingRequestCount === 1 ? '' : 's'} — requests create zero ledger movement until approved by an Admin.`
                  : 'All submitted site wallet setup requests have been processed.'}
              </p>
            </div>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Requested Wallet</th>
                  <th>Custodian</th>
                  <th>Proposed Funding</th>
                  <th>Status</th>
                  {isAdmin && <th>Review</th>}
                </tr>
              </thead>
              <tbody>
                {visibleRequests.map((req) => {
                  const proj = projectMap.get(req.project_id);
                  const fundSrc = req.fund_from_account_id
                    ? accountMap.get(req.fund_from_account_id)
                    : null;
                  return (
                    <tr key={req.id}>
                      <td>
                        {proj ? (
                          <Link
                            href={`/cashflow/projects/${proj.id}`}
                            style={{ fontWeight: 600, color: 'inherit' }}
                          >
                            {proj.name}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <strong>{req.wallet_name}</strong>
                      </td>
                      <td>{req.custodian || '—'}</td>
                      <td>
                        {req.proposed_transfer_cents > 0 ? (
                          <>
                            <strong>{formatPhp(req.proposed_transfer_cents)}</strong>
                            {fundSrc && (
                              <div className={styles.kpiHint}>From {fundSrc.name} (pending)</div>
                            )}
                          </>
                        ) : (
                          <span className={styles.kpiHint}>₱0.00 (no initial transfer)</span>
                        )}
                      </td>
                      <td>
                        <span
                          className={`${styles.badge} ${
                            req.status === 'approved'
                              ? styles.badgeCleared
                              : req.status === 'rejected'
                                ? styles.badgeVoid
                                : styles.badgePending
                          }`}
                        >
                          {req.status}
                        </span>
                        {req.decision_note && (
                          <div className={styles.kpiHint}>{req.decision_note}</div>
                        )}
                      </td>
                      {isAdmin && (
                        <td>
                          {req.status === 'pending' ? (
                            <div className={styles.filters} style={{ gap: '6px' }}>
                              <form action={decisionFormAction}>
                                <input type="hidden" name="request_id" value={req.id} />
                                <input type="hidden" name="decision" value="approved" />
                                <button
                                  type="submit"
                                  className={`${styles.btnPrimary} ${styles.btnSmall}`}
                                  disabled={decisionPending}
                                >
                                  Approve (₱0)
                                </button>
                              </form>
                              <form action={decisionFormAction}>
                                <input type="hidden" name="request_id" value={req.id} />
                                <input type="hidden" name="decision" value="rejected" />
                                <input type="hidden" name="decision_note" value="Rejected by admin" />
                                <button
                                  type="submit"
                                  className={`${styles.btnOutline} ${styles.btnSmall}`}
                                  disabled={decisionPending}
                                >
                                  Reject
                                </button>
                              </form>
                            </div>
                          ) : (
                            <span className={styles.kpiHint}>Processed</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className={styles.panel}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Account</th>
                <th>Scope &amp; Type</th>
                <th>Opening Date</th>
                <th className={styles.num}>Opening Balance</th>
                <th className={styles.num}>Current Cleared Balance</th>
                <th className={styles.num}>Pending Activity</th>
                {isAdmin && <th>Status</th>}
              </tr>
            </thead>
            <tbody>
              {accounts.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} style={{ textAlign: 'center', padding: '28px' }}>
                    No accounts created yet.
                  </td>
                </tr>
              ) : (
                accounts.map((acc) => {
                  const pendNet = acc.pendingInflowCents - acc.pendingOutflowCents;
                  const dedicatedProj = acc.dedicated_project_id
                    ? projectMap.get(acc.dedicated_project_id)
                    : null;
                  return (
                    <tr key={acc.id} className={acc.is_archived ? styles.rowVoid : undefined}>
                      <td>
                        <Link
                          href={`/cashflow/transactions?account=${acc.id}`}
                          style={{ fontWeight: 600, color: 'inherit', textDecoration: 'none' }}
                        >
                          {acc.name}
                        </Link>
                        {acc.account_last4 && (
                          <div className={styles.kpiHint}>Ending in ••{acc.account_last4}</div>
                        )}
                        {acc.custodian && (
                          <div className={styles.kpiHint}>Custodian: {acc.custodian}</div>
                        )}
                      </td>
                      <td>
                        <div>{ACCOUNT_TYPE_LABELS[acc.account_type]}</div>
                        <div className={styles.kpiHint}>
                          {dedicatedProj ? (
                            <>
                              Dedicated wallet ·{' '}
                              <Link
                                href={`/cashflow/projects/${dedicatedProj.id}`}
                                style={{ color: 'inherit' }}
                              >
                                {dedicatedProj.name}
                              </Link>
                            </>
                          ) : (
                            'Shared company account'
                          )}
                        </div>
                      </td>
                      <td>{acc.opening_date}</td>
                      <td className={styles.num}>{formatPhp(acc.opening_balance_cents)}</td>
                      <td className={styles.num}>
                        <strong>{formatPhp(acc.balanceCents)}</strong>
                      </td>
                      <td
                        className={`${styles.num} ${
                          pendNet > 0 ? styles.positive : pendNet < 0 ? styles.negative : ''
                        }`}
                      >
                        {pendNet !== 0 ? (
                          <div>{formatPhp(pendNet, { signed: true })}</div>
                        ) : acc.pendingCount === 0 ? (
                          '—'
                        ) : null}
                        {acc.pendingCount > 0 && (
                          <Link
                            href={`/cashflow/transactions?account=${acc.id}&status=pending`}
                            className={styles.kpiHint}
                            style={{ textDecoration: 'underline' }}
                          >
                            {acc.pendingCount} pending item{acc.pendingCount === 1 ? '' : 's'} ›
                          </Link>
                        )}
                      </td>
                      {isAdmin && (
                        <td>
                          <button
                            type="button"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            disabled={isUpdating}
                            onClick={() => {
                              startUpdate(async () => {
                                const res = await toggleArchiveAccountAction(
                                  acc.id,
                                  !acc.is_archived,
                                );
                                setArchiveFeedback({
                                  ok: res.ok,
                                  message: res.message,
                                  blockedAccountId: res.ok ? undefined : acc.id,
                                  blockedAccountName: res.ok ? undefined : acc.name,
                                  hasPending: acc.pendingCount > 0,
                                });
                              });
                            }}
                          >
                            {acc.is_archived ? 'Restore' : 'Archive'}
                          </button>
                        </td>
                      )}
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
