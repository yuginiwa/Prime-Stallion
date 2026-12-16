'use client';

import { useActionState } from 'react';
import type { AuditLogRow, UserProfile } from '@/domain/cashflow';
import { updateUserRoleAction, type ActionResult } from '../actions';
import styles from '../cashflow.module.css';

const initialResult: ActionResult = { ok: false, message: '' };

function MemberRow({
  member,
  isSelf,
}: {
  member: UserProfile;
  isSelf: boolean;
}) {
  const [state, formAction, pending] = useActionState(updateUserRoleAction, initialResult);

  return (
    <tr>
      <td>
        <strong>{member.full_name}</strong>
        {isSelf && <span className={styles.kpiHint}> (You)</span>}
        <div className={styles.kpiHint}>{member.email}</div>
      </td>
      <td colSpan={3}>
        <form action={formAction} className={styles.filters}>
          <input type="hidden" name="user_id" value={member.id} />
          <select
            name="role"
            defaultValue={member.role}
            aria-label={`Role for ${member.full_name}`}
            className={styles.select}
            disabled={isSelf}
          >
            <option value="admin">Admin (Full + Void + Audit)</option>
            <option value="encoder">Encoder (Record &amp; Clear Own)</option>
            <option value="viewer">Viewer (Read-Only)</option>
          </select>
          <select
            name="is_active"
            defaultValue={member.is_active ? 'true' : 'false'}
            aria-label={`Access status for ${member.full_name}`}
            className={styles.select}
            disabled={isSelf}
          >
            <option value="true">Active</option>
            <option value="false">Deactivated</option>
          </select>
          {!isSelf && (
            <button type="submit" className={`${styles.btnDark} ${styles.btnSmall}`} disabled={pending}>
              {pending ? 'Saving…' : 'Update'}
            </button>
          )}
          {state.message && (
            <span className={state.ok ? styles.positive : styles.negative} style={{ fontSize: '0.82rem' }}>
              {state.message}
            </span>
          )}
        </form>
      </td>
    </tr>
  );
}

export function AdminClient({
  currentUserId,
  profiles,
  auditLogs,
}: {
  currentUserId: string;
  profiles: UserProfile[];
  auditLogs: AuditLogRow[];
}) {
  const profileMap = new Map(profiles.map((p) => [p.id, p]));

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Admin &amp; Immutable Audit Trail</h1>
          <p className={styles.pageSub}>
            Manage authorized personnel roles and review every recorded create, clear, void, and export action.
          </p>
        </div>
      </div>

      <section className={styles.panel} aria-labelledby="users-heading">
        <div className={styles.panelHead}>
          <h2 id="users-heading">Authorized Team Access</h2>
          <span className={styles.kpiHint}>
            Invite new users via Supabase Dashboard → Authentication → Users (public sign-up is disabled)
          </span>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Team Member</th>
                <th>Role, Status &amp; Save</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((member) => (
                <MemberRow
                  key={member.id}
                  member={member}
                  isSelf={member.id === currentUserId}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="audit-heading">
        <div className={styles.panelHead}>
          <h2 id="audit-heading">Immutable Audit Log (Last {auditLogs.length} Events)</h2>
          <span className={styles.kpiHint}>Append-only — updates and deletes are blocked in Postgres</span>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '24px' }}>
                    No audit events logged yet.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => {
                  const actor = log.actor_id ? profileMap.get(log.actor_id) : null;
                  const summaryObj = log.after_data ?? log.before_data;
                  const compactSummary = summaryObj
                    ? JSON.stringify(summaryObj).slice(0, 140)
                    : '—';
                  return (
                    <tr key={log.id}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '0.82rem' }}>
                        {log.created_at.replace('T', ' ').slice(0, 19)} UTC
                      </td>
                      <td>{actor ? actor.full_name : log.actor_id?.slice(0, 8) ?? 'System'}</td>
                      <td>
                        <span
                          className={`${styles.badge} ${
                            log.action === 'void'
                              ? styles.badgeOutflow
                              : log.action === 'create'
                                ? styles.badgeInflow
                                : styles.badgeCleared
                          }`}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td>
                        <code>{log.entity_table}</code>
                        <div className={styles.kpiHint}>{log.entity_id.slice(0, 16)}</div>
                      </td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--quiet)', wordBreak: 'break-word' }}>
                        {compactSummary}
                      </td>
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
