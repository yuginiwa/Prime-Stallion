import Link from 'next/link';
import { formatPhp, formatShortDate } from '@/domain/cashflow';
import {
  CASE_STATUS_LABELS,
  computeBillingProofState,
} from '@/domain/client-care';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getClientCareDataset } from '@/lib/client-care/dal';
import styles from '@/app/estimates/estimates.module.css';

export const dynamic = 'force-dynamic';

export default async function ClientPortalHomePage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/client' }),
    getClientCareDataset(),
  ]);

  const isStaff = session.profile.role === 'admin' || session.profile.role === 'encoder';
  const myGrants = dataset.memberships.filter(
    (m) =>
      m.status === 'active' &&
      (m.user_id === session.userId ||
        m.email.toLowerCase() === session.profile.email.toLowerCase()),
  );
  const canViewBilling = isStaff || myGrants.some((g) => g.can_view_billing);

  const releasedUpdates = dataset.releases.filter(
    (r) => r.status === 'released' && r.release_kind === 'progress_update',
  );
  const latestUpdate = releasedUpdates[0] ?? null;
  const openDecisions = dataset.decisions.filter((d) => d.status === 'open');
  const activeCases = dataset.cases.filter(
    (c) => c.status !== 'closed' && c.status !== 'closed_unconfirmed',
  );
  const completedHandover = dataset.handoverPacks.some((h) => h.status === 'completed');

  // Summarize billing ONLY if authorized (C11!)
  const latestProof = canViewBilling ? dataset.paymentProofs[0] ?? null : null;
  const billingSummary =
    canViewBilling && latestProof
      ? computeBillingProofState({
          grossBillingCents: latestProof.gross_billing_cents,
          retentionHeldCents: latestProof.retention_held_cents,
          priorClearedCents: latestProof.prior_cleared_cents,
          proofs: dataset.paymentProofs
            .filter((p) => p.billing_ref === latestProof.billing_ref)
            .map((p) => ({
              submissionKey: p.submission_key ?? p.id,
              claimedAmountCents: p.claimed_amount_cents,
              status: p.status,
              matchedAmountCents: p.matched_amount_cents,
            })),
        })
      : null;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Welcome, {session.profile.full_name}</h1>
          <p className={styles.pageSub}>
            {myGrants.length > 0
              ? `Assigned unit(s): ${myGrants.map((g) => `${g.project_code} · ${g.unit_label}`).join(', ')}`
              : isStaff
                ? 'Staff preview mode — clients see only their assigned projects, units, and released snapshots (C01–C04).'
                : 'No active property grant is assigned to your account yet. Contact your Prime Stallion project coordinator.'}
          </p>
        </div>

        <div className={styles.actions}>
          {isStaff && (
            <Link href="/admin/client-access" className={styles.btnOutline}>
              Manage Client Access ›
            </Link>
          )}
          <Link href="/client/service/new" className={styles.btnPrimary}>
            Request Service ›
          </Link>
        </div>
      </div>

      {!dataset.schemaReady && (
        <div className={styles.statusWarn} role="status">
          <strong>Database migration required:</strong> Run{' '}
          <code>supabase/migrations/014_warranty_client_portal_schema.sql</code> in Supabase SQL
          Editor to activate Client Portal releases, decisions, proofs, and service cases.
        </div>
      )}

      {/* Priority 1: Pending Client Decisions */}
      {openDecisions.length > 0 && (
        <section className={styles.panel} style={{ borderColor: '#c5a14d', background: '#fdfaf2' }}>
          <div className={styles.panelHead}>
            <h2>Needs your attention ({openDecisions.length} pending decision{openDecisions.length === 1 ? '' : 's'})</h2>
            <Link href="/client/decisions" className={styles.btnPrimary}>
              Review Decisions ›
            </Link>
          </div>
          <p className={styles.pageSub} style={{ marginBottom: 0 }}>
            Latest pending item: <strong>{openDecisions[0].decision_ref} · {openDecisions[0].title}</strong>
            {openDecisions[0].due_date ? ` (Due ${formatShortDate(openDecisions[0].due_date)})` : ''}
          </p>
        </section>
      )}

      {/* Post-Turnover Promotion: Request Service & Home Documents above Construction Archive */}
      {completedHandover && (
        <section className={styles.panel} style={{ borderColor: '#161512' }}>
          <div className={styles.panelHead}>
            <h2>After-sales care &amp; home documents</h2>
            <Link href="/client/service/new" className={styles.btnPrimary}>
              Request Service ›
            </Link>
          </div>
          <p className={styles.pageSub} style={{ marginBottom: 0 }}>
            Your property handover pack is active ({dataset.handoverPacks.length} pack record).
            Report any issue anytime or retrieve your turnover &amp; warranty documents below.
          </p>
        </section>
      )}

      {/* Client Home Cards */}
      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Construction progress</span>
          <strong className={styles.kpiValue}>
            {latestUpdate?.verified_pct !== null && latestUpdate?.verified_pct !== undefined
              ? `${latestUpdate.verified_pct}%`
              : 'No release yet'}
          </strong>
          <span className={styles.kpiHint}>
            {latestUpdate
              ? `Cutoff ${formatShortDate(latestUpdate.cutoff_date)}${
                  latestUpdate.planned_pct !== null ? ` · ${latestUpdate.planned_pct}% planned` : ''
                }`
              : 'Published weekly updates appear here once approved'}
          </span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Schedule outlook</span>
          <strong className={styles.kpiValue} style={{ fontSize: '1.15rem' }}>
            {latestUpdate?.forecast_finish_date
              ? formatShortDate(latestUpdate.forecast_finish_date)
              : 'TBD'}
          </strong>
          <span className={styles.kpiHint}>
            Agreed: {latestUpdate?.agreed_finish_date ? formatShortDate(latestUpdate.agreed_finish_date) : '—'} · Next update:{' '}
            {latestUpdate?.next_update_date ? formatShortDate(latestUpdate.next_update_date) : '—'}
          </span>
        </article>

        {canViewBilling && (
          <article className={styles.panel}>
            <span className={styles.kpiLabel}>Billing statement</span>
            <strong className={styles.kpiValue}>
              {billingSummary ? formatPhp(billingSummary.outstandingCents, { wholeOnly: true }) : '₱0'}
            </strong>
            <span className={styles.kpiHint}>
              {billingSummary
                ? `Outstanding · ${formatPhp(billingSummary.heldRetentionCents, { wholeOnly: true })} held · ${formatPhp(billingSummary.pendingReviewCents, { wholeOnly: true })} checking`
                : 'No client billings uploaded yet'}
            </span>
          </article>
        )}

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>My service cases</span>
          <strong className={styles.kpiValue}>{activeCases.length}</strong>
          <span className={styles.kpiHint}>
            {dataset.cases.length} total case(s) · {dataset.releases.filter((r) => r.status === 'released').length} released file(s)
          </span>
        </article>
      </section>

      {/* Latest Released Update Card */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Latest released update</h2>
          <Link href="/client/updates" className={`${styles.btnOutline} ${styles.btnSmall}`}>
            All Updates &amp; Files ›
          </Link>
        </div>
        {!latestUpdate ? (
          <p className={styles.pageSub}>
            No approved progress update has been released yet. Internal site notes stay private
            until the Project Manager approves and publishes a client-safe copy (C03).
          </p>
        ) : (
          <div>
            <strong>
              {latestUpdate.project_code} · {latestUpdate.title}
            </strong>{' '}
            <span style={{ fontSize: '0.8rem', color: '#5b5a52' }}>
              (Released {latestUpdate.released_at ? formatShortDate(latestUpdate.released_at.slice(0, 10)) : latestUpdate.cutoff_date})
            </span>
            <p style={{ marginTop: '8px' }}>{latestUpdate.client_summary}</p>
            {latestUpdate.next_steps && (
              <p style={{ fontSize: '0.88rem', color: '#5b5a52' }}>
                <strong>What comes next:</strong> {latestUpdate.next_steps}
              </p>
            )}
          </div>
        )}
      </section>

      {/* My Service Cases */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>My service cases ({dataset.cases.length})</h2>
          <Link href="/client/service/new" className={`${styles.btnPrimary} ${styles.btnSmall}`}>
            + Request Service
          </Link>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Reference</th>
                <th>Property &amp; Room</th>
                <th>Issue</th>
                <th>Status</th>
                <th>Next Update</th>
                <th>Timeline</th>
              </tr>
            </thead>
            <tbody>
              {dataset.cases.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '20px', color: '#6b685d' }}>
                    No service requests submitted yet.
                  </td>
                </tr>
              ) : (
                dataset.cases.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.case_ref}</strong>
                    </td>
                    <td>
                      {c.project_code} · {c.unit_label}
                      <div style={{ fontSize: '0.75rem', color: '#6b685d' }}>{c.room_area}</div>
                    </td>
                    <td>{c.title}</td>
                    <td>
                      <strong>{CASE_STATUS_LABELS[c.status]}</strong>
                    </td>
                    <td>
                      {c.next_client_update_due ? formatShortDate(c.next_client_update_due) : '—'}
                    </td>
                    <td>
                      <Link
                        href={`/client/cases/${c.id}`}
                        className={`${styles.btnOutline} ${styles.btnSmall}`}
                      >
                        Open Case ›
                      </Link>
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
