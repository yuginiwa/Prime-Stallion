'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { addDaysIso, formatPhp, type UserRole } from '@/domain/cashflow';
import {
  QUOTATION_STATUS_LABELS,
  type QuotationStatus,
} from '@/domain/quotations';
import type { QuotationListEntry } from '@/lib/quotations/dal';
import styles from '@/app/estimates/estimates.module.css';

type QueueKey = 'all' | 'my_drafts' | 'in_review' | 'ready_to_send' | 'followup_due' | 'expiring_soon';

function badgeForStatus(st: QuotationStatus): string {
  if (st === 'approved' || st === 'issued' || st === 'client_confirmed' || st === 'contract_signed') {
    return styles.badgeGreen;
  }
  if (st === 'in_review' || st === 'changes_requested' || st === 'revision_requested') {
    return styles.badgeAmber;
  }
  if (st === 'expired' || st === 'declined' || st === 'withdrawn') return styles.badgeRed;
  if (st === 'draft') return styles.badgeSlate;
  return styles.badgeMuted;
}

export function QuotationsDashboardClient({
  role,
  currentUserId,
  quotations,
  todayIso,
  schemaReady,
}: {
  role: UserRole;
  currentUserId: string;
  quotations: QuotationListEntry[];
  todayIso: string;
  schemaReady: boolean;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [queue, setQueue] = useState<QueueKey>('all');
  const [reminderDays, setReminderDays] = useState(5);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const expiryWindowCutoff = addDaysIso(todayIso, reminderDays);

  const counts = useMemo(() => {
    let myDrafts = 0;
    let inReview = 0;
    let readyToSend = 0;
    let followupDue = 0;
    let expiringSoon = 0;
    let activeIssuedPipelineCents = 0;

    for (const q of quotations) {
      if (
        (q.owner_id === currentUserId || q.preparer_id === currentUserId) &&
        ['draft', 'changes_requested', 'revision_requested'].includes(q.latest_status)
      ) {
        myDrafts += 1;
      }
      if (q.latest_status === 'in_review') inReview += 1;
      if (q.latest_status === 'approved') readyToSend += 1;
      if (q.latest_status === 'issued' && q.next_action_due && q.next_action_due <= todayIso) {
        followupDue += 1;
      }
      const validUntil = q.issuedRevision?.valid_until ?? q.workingRevision?.valid_until;
      if (
        ['approved', 'issued'].includes(q.latest_status) &&
        validUntil &&
        validUntil >= todayIso &&
        validUntil <= expiryWindowCutoff
      ) {
        expiringSoon += 1;
      }
      // Count proposal ONCE using current issued selection only; exclude expired/declined/withdrawn
      if (
        q.issuedRevision &&
        ['issued', 'client_confirmed'].includes(q.latest_status) &&
        (!q.issuedRevision.valid_until || q.issuedRevision.valid_until >= todayIso)
      ) {
        activeIssuedPipelineCents += q.issuedRevision.selected_total_cents;
      }
    }

    return {
      myDrafts,
      inReview,
      readyToSend,
      followupDue,
      expiringSoon,
      activeIssuedPipelineCents,
    };
  }, [quotations, currentUserId, todayIso, expiryWindowCutoff]);

  const filtered = useMemo(() => {
    const qText = search.trim().toLowerCase();
    return quotations.filter((q) => {
      if (queue === 'my_drafts') {
        if (
          (q.owner_id !== currentUserId && q.preparer_id !== currentUserId) ||
          !['draft', 'changes_requested', 'revision_requested'].includes(q.latest_status)
        ) {
          return false;
        }
      } else if (queue === 'in_review' && q.latest_status !== 'in_review') {
        return false;
      } else if (queue === 'ready_to_send' && q.latest_status !== 'approved') {
        return false;
      } else if (queue === 'followup_due') {
        if (q.latest_status !== 'issued' || !q.next_action_due || q.next_action_due > todayIso) {
          return false;
        }
      } else if (queue === 'expiring_soon') {
        const validUntil = q.issuedRevision?.valid_until ?? q.workingRevision?.valid_until;
        if (
          !['approved', 'issued'].includes(q.latest_status) ||
          !validUntil ||
          validUntil < todayIso ||
          validUntil > expiryWindowCutoff
        ) {
          return false;
        }
      }

      if (statusFilter !== 'all' && q.latest_status !== statusFilter) return false;
      if (qText) {
        const hay = `${q.quotation_no} ${q.client_name} ${q.project_name} ${q.municipality} ${q.province} ${q.ownerName} ${q.preparerName}`.toLowerCase();
        if (!hay.includes(qText)) return false;
      }
      return true;
    });
  }, [quotations, queue, search, statusFilter, currentUserId, todayIso, expiryWindowCutoff]);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Quotation Generator</h1>
          <p className={styles.pageSub}>
            Build client-ready 3-page proposals with provisional allowances, optional additions,
            reconciled milestone schedules, and approval locks. Active issued pipeline:{' '}
            <strong>{formatPhp(counts.activeIssuedPipelineCents, { wholeOnly: true })}</strong>{' '}
            (outside Cash Flow).
          </p>
        </div>

        {canEdit && (
          <div className={styles.actions}>
            <Link href="/quotations/new" className={styles.btnPrimary}>
              + New quotation
            </Link>
            <Link href="/quotations/new?demo=silang" className={styles.btnDark}>
              Load Silang Sample
            </Link>
          </div>
        )}
      </div>

      {!schemaReady && (
        <div className={styles.statusWarn} role="status">
          <strong>Database migration pending:</strong> Run{' '}
          <code>supabase/migrations/005_quotations_schema.sql</code> in Supabase SQL Editor to
          persist quotations, approvals, and PDFs. You can already explore the interactive{' '}
          <Link href="/quotations/new?demo=silang" style={{ color: 'inherit', fontWeight: 700 }}>
            Silang Residence Proposal Studio
          </Link>
          .
        </div>
      )}

      {/* 5 Actionable Queue Cards */}
      <section
        className={styles.kpiGrid}
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}
        aria-label="Quotation approval and follow-up queues"
      >
        {(
          [
            ['my_drafts', 'My drafts', counts.myDrafts, 'Drafts & changes requested'],
            ['in_review', 'Awaiting review', counts.inReview, 'Submitted for sign-off'],
            ['ready_to_send', 'Ready to send', counts.readyToSend, 'Approved & locked'],
            ['followup_due', 'Follow-up due', counts.followupDue, 'Issued due on/before today'],
            ['expiring_soon', 'Expiring soon', counts.expiringSoon, `Within ${reminderDays} days`],
          ] as Array<[QueueKey, string, number, string]>
        ).map(([key, label, count, hint]) => (
          <button
            key={key}
            type="button"
            className={`${styles.kpiBtn} ${queue === key ? styles.kpiBtnActive : ''}`}
            onClick={() => setQueue(queue === key ? 'all' : key)}
          >
            <span className={styles.kpiLabel}>{label}</span>
            <strong className={styles.kpiValue}>{count}</strong>
            <span className={styles.kpiHint}>{hint}</span>
          </button>
        ))}
      </section>

      <section className={styles.panel} aria-label="Quotation list">
        <div className={styles.actions}>
          <input
            type="search"
            className={styles.input}
            aria-label="Search quotations"
            placeholder="Search PS-QTN-..., client, project, municipality, or estimator..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ flex: '1 1 240px' }}
          />
          <select
            className={styles.select}
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All statuses</option>
            {(Object.keys(QUOTATION_STATUS_LABELS) as QuotationStatus[]).map((st) => (
              <option key={st} value={st}>
                {QUOTATION_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem' }}>
            Expiry window (days):
            <input
              type="number"
              min={1}
              max={60}
              value={reminderDays}
              onChange={(e) => setReminderDays(Math.max(1, Number(e.target.value) || 5))}
              className={styles.input}
              style={{ width: '70px' }}
            />
          </label>
          {queue !== 'all' && (
            <button
              type="button"
              className={`${styles.btnOutline} ${styles.btnSmall}`}
              onClick={() => setQueue('all')}
            >
              Clear queue
            </button>
          )}
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Quotation</th>
                <th>Client &amp; Project</th>
                <th>Working vs Issued</th>
                <th className={styles.num}>Selected Total</th>
                <th>Validity</th>
                <th>Status</th>
                <th>Next Action</th>
                <th>Open</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '28px' }}>
                    {quotations.length === 0
                      ? 'No quotations saved yet. Click "+ New quotation" or "Load Silang Sample" above.'
                      : 'No quotations match your active filters.'}
                  </td>
                </tr>
              ) : (
                filtered.map((q) => {
                  const activeRev = q.issuedRevision ?? q.workingRevision;
                  return (
                    <tr key={q.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <Link
                          href={`/quotations/${q.id}`}
                          style={{ fontWeight: 700, color: 'inherit', textDecoration: 'none' }}
                        >
                          {q.quotation_no}
                        </Link>
                        <div className={styles.kpiHint}>
                          {q.ownerName}
                          {q.is_restricted ? ' · Restricted' : ''}
                        </div>
                      </td>
                      <td>
                        <strong>{q.client_name || 'Unnamed Client'}</strong>
                        <div className={styles.kpiHint}>
                          {q.project_name}
                          {q.municipality ? ` · ${q.municipality}` : ''}
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div>
                          Working: <strong>R{String(q.current_draft_rev_no).padStart(2, '0')}</strong>
                        </div>
                        <div className={styles.kpiHint}>
                          Issued:{' '}
                          {q.current_issued_rev_no
                            ? `R${String(q.current_issued_rev_no).padStart(2, '0')}`
                            : 'Not issued yet'}
                        </div>
                      </td>
                      <td className={styles.num}>
                        {activeRev ? (
                          <>
                            <strong>{formatPhp(activeRev.selected_total_cents, { wholeOnly: true })}</strong>
                            {activeRev.provisional_included_cents > 0 && (
                              <div className={styles.kpiHint}>
                                Incl. {formatPhp(activeRev.provisional_included_cents, { wholeOnly: true })} prov.
                              </div>
                            )}
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {activeRev?.valid_until ? (
                          <span
                            className={
                              activeRev.valid_until < todayIso ? styles.negative : undefined
                            }
                          >
                            {activeRev.valid_until}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <span className={`${styles.badge} ${badgeForStatus(q.latest_status)}`}>
                          {QUOTATION_STATUS_LABELS[q.latest_status]}
                        </span>
                      </td>
                      <td>
                        <div>{q.next_action || '—'}</div>
                        {q.next_action_due && (
                          <div className={styles.kpiHint}>Due {q.next_action_due}</div>
                        )}
                      </td>
                      <td>
                        <div className={styles.actions} style={{ gap: '6px' }}>
                          <Link
                            href={`/quotations/${q.id}`}
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                          >
                            Open ›
                          </Link>
                          {q.latest_status === 'in_review' && (
                            <Link
                              href={`/quotations/${q.id}/review`}
                              className={`${styles.btnPrimary} ${styles.btnSmall}`}
                            >
                              Review
                            </Link>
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
    </>
  );
}
