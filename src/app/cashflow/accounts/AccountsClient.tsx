'use client';

import Link from 'next/link';
import { useActionState, useState, useTransition } from 'react';
import {
  ACCOUNT_TYPE_LABELS,
  formatPhp,
  type AccountBalance,
  type UserRole,
} from '@/domain/cashflow';
import {
  createAccountAction,
  toggleArchiveAccountAction,
  type ActionResult,
} from '../actions';
import styles from '../cashflow.module.css';

const initialResult: ActionResult = { ok: false, message: '' };

export function AccountsClient({
  role,
  accounts,
  todayIso,
}: {
  role: UserRole;
  accounts: AccountBalance[];
  todayIso: string;
}) {
  const isAdmin = role === 'admin';
  const [showForm, setShowForm] = useState(false);
  const [archiveMsg, setArchiveMsg] = useState('');
  const [isUpdating, startUpdate] = useTransition();

  const [createState, createFormAction, createPending] = useActionState(
    createAccountAction,
    initialResult,
  );

  const totalActive = accounts
    .filter((a) => !a.is_archived)
    .reduce((sum, a) => sum + a.balanceCents, 0);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Accounts &amp; Fund Wallets</h1>
          <p className={styles.pageSub}>
            Combined active balance across {accounts.filter((a) => !a.is_archived).length} accounts:{' '}
            <strong>{formatPhp(totalActive)}</strong>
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
      {archiveMsg && (
        <div className={styles.statusOk} role="status">
          {archiveMsg}
        </div>
      )}

      {showForm && isAdmin && (
        <section className={styles.panel} aria-labelledby="new-account-title">
          <h2 id="new-account-title">Add Company Account or Site Wallet</h2>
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
            <div className={`${styles.filters} ${styles.fieldFull}`}>
              <button type="submit" className={styles.btnPrimary} disabled={createPending}>
                {createPending ? 'Creating…' : 'Save Account'}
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
                <th>Account</th>
                <th>Type</th>
                <th>Opening Date</th>
                <th className={styles.num}>Opening Balance</th>
                <th className={styles.num}>Current Cleared Balance</th>
                <th className={styles.num}>Pending Net</th>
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
                  return (
                    <tr key={acc.id} className={acc.is_archived ? styles.rowVoid : undefined}>
                      <td>
                        <strong>{acc.name}</strong>
                        {acc.account_last4 && (
                          <div className={styles.kpiHint}>Ending in ••{acc.account_last4}</div>
                        )}
                      </td>
                      <td>{ACCOUNT_TYPE_LABELS[acc.account_type]}</td>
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
                        {pendNet === 0 ? '—' : formatPhp(pendNet, { signed: true })}
                      </td>
                      {isAdmin && (
                        <td>
                          <button
                            type="button"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            disabled={isUpdating}
                            onClick={() => {
                              startUpdate(async () => {
                                const res = await toggleArchiveAccountAction(acc.id, !acc.is_archived);
                                setArchiveMsg(res.message);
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
