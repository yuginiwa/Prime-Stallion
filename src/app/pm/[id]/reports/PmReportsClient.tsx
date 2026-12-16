'use client';

import { useActionState, useMemo, useState } from 'react';
import {
  addDaysIso,
  formatPhp,
  formatShortDate,
  type UserRole,
} from '@/domain/cashflow';
import {
  buildClientSafeWeeklyUpdate,
  computeCommercialSummary,
  computeForecastDelayDays,
  computeProjectProgress,
} from '@/domain/pm';
import type { PmProjectDetailDataset } from '@/lib/pm/dal';
import { saveClientUpdateAction, type PmActionResult } from '../../actions';
import styles from '@/app/estimates/estimates.module.css';

const initialResult: PmActionResult = { ok: false, message: '' };

export function PmReportsClient({
  role,
  detail,
}: {
  role: UserRole;
  detail: PmProjectDetailDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';

  const prog = useMemo(() => computeProjectProgress(detail.tasks), [detail.tasks]);
  const delayDays = computeForecastDelayDays(
    detail.pm.agreed_finish_date,
    detail.pm.forecast_finish_date,
  );
  const commercial = useMemo(
    () =>
      computeCommercialSummary({
        signedContractCents: detail.financePosition.approvedContractCents,
        approvedBudgetCents: detail.financePosition.approvedBudgetCents,
        paidCents: detail.financePosition.spentCents,
        openCommitmentsCents: detail.financePosition.unpaidCommitmentsCents,
        remainingUncommittedCents: detail.pm.remaining_uncommitted_cents,
      }),
    [detail.financePosition, detail.pm.remaining_uncommitted_cents],
  );

  const openClientDecision = detail.issues.find(
    (i) => i.status === 'open' && i.issue_kind === 'client_decision',
  );
  const verifiedHighlights = useMemo(() => {
    const done = detail.tasks
      .filter((t) => t.verified_qty > 0)
      .slice(0, 2)
      .map((t) =>
        t.verified_qty >= t.approved_qty
          ? `completed ${t.title.toLowerCase()}`
          : `${t.verified_qty} of ${t.approved_qty} ${t.unit} of ${t.title.toLowerCase()}`,
      );
    return done;
  }, [detail.tasks]);

  const generatedClientText = useMemo(
    () =>
      buildClientSafeWeeklyUpdate({
        cutoffDateIso: detail.todayIso,
        verifiedPct: prog.verifiedPct,
        plannedPct: prog.plannedPct,
        highlights: verifiedHighlights,
        nextDecision: openClientDecision
          ? `Pending client confirmation: ${openClientDecision.title}.`
          : undefined,
        agreedFinishIso: detail.pm.agreed_finish_date,
        forecastFinishIso: detail.pm.forecast_finish_date,
        nextPlanDateIso: addDaysIso(detail.todayIso, 3),
      }),
    [
      detail.todayIso,
      prog.verifiedPct,
      prog.plannedPct,
      verifiedHighlights,
      openClientDecision,
      detail.pm.agreed_finish_date,
      detail.pm.forecast_finish_date,
    ],
  );

  const [draftText, setDraftText] = useState(generatedClientText);
  const [recipient, setRecipient] = useState(detail.cf.client_name || '');
  const [channel, setChannel] = useState('Messenger');
  const [copied, setCopied] = useState(false);

  const [saveState, saveAction, savePending] = useActionState(
    saveClientUpdateAction,
    initialResult,
  );

  const openIssues = detail.issues.filter((i) => i.status === 'open');
  const pendingLines = detail.reportLines.filter((l) => l.status === 'pending_review');
  const clientApprovedFiles = detail.drawings.filter(
    (d) => d.release_status === 'current' && d.is_client_visible,
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Weekly Updates &amp; Reports</h1>
          <p className={styles.pageSub}>
            {detail.cf.name} ({detail.cf.code}) · Dual-audience reporting (P16): internal cost &amp;
            margin metrics stay strictly separated from the client-safe update.
          </p>
        </div>
      </div>

      {saveState.message && (
        <div className={saveState.ok ? styles.statusOk : styles.statusErr} role="status">
          {saveState.message}
        </div>
      )}

      <div className={styles.fieldGrid} style={{ alignItems: 'start' }}>
        {/* Left: INTERNAL MANAGEMENT SUMMARY (Never shared with clients) */}
        <section className={styles.panel} style={{ display: 'grid', gap: '12px' }}>
          <div className={styles.panelHead}>
            <h2>Internal Management Summary</h2>
            <span className={`${styles.badge} ${styles.badgeRed}`}>Internal Only</span>
          </div>
          <p className={styles.kpiHint}>
            Contains internal budget, paid expenses, open supplier commitments, and forecast
            overrun. Do not forward this card to clients.
          </p>

          <div style={{ display: 'grid', gap: '8px', fontSize: '0.88rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Verified vs planned progress</span>
              <strong>
                {prog.verifiedPct}% vs {prog.plannedPct}% ({prog.variancePp >= 0 ? `+${prog.variancePp}` : prog.variancePp} pp)
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Schedule variance</span>
              <strong className={delayDays && delayDays > 0 ? styles.negative : styles.positive}>
                {delayDays === null
                  ? 'Dates pending'
                  : delayDays > 0
                    ? `${delayDays} calendar days late`
                    : 'On schedule'}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Unverified site report lines</span>
              <strong>{pendingLines.length}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Open site issues / RFIs</span>
              <strong>{openIssues.length}</strong>
            </div>
            <hr style={{ border: 0, borderTop: '1px solid #eceae2', margin: '4px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Signed contract value</span>
              <strong>{formatPhp(commercial.signedContractCents, { wholeOnly: true })}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Approved internal cost budget</span>
              <strong>{formatPhp(commercial.approvedBudgetCents, { wholeOnly: true })}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Paid + Open commitments</span>
              <strong>
                {formatPhp(commercial.paidCents + commercial.openCommitmentsCents, {
                  wholeOnly: true,
                })}
                {commercial.committedBudgetPct !== null
                  ? ` (${commercial.committedBudgetPct}%)`
                  : ''}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Forecast final cost (EAC)</span>
              <strong
                className={
                  commercial.forecastVarianceCents > 0 ? styles.negative : styles.positive
                }
              >
                {formatPhp(commercial.forecastFinalCostCents, { wholeOnly: true })}
                {commercial.forecastVarianceCents > 0
                  ? ` (${formatPhp(commercial.forecastVarianceCents, { wholeOnly: true })} overrun)`
                  : ''}
              </strong>
            </div>
          </div>
        </section>

        {/* Right: CLIENT-SAFE WEEKLY UPDATE COMPOSER (P16) */}
        <section className={styles.panel} style={{ display: 'grid', gap: '12px' }}>
          <div className={styles.panelHead}>
            <h2>Client-Safe Weekly Update</h2>
            <span className={`${styles.badge} ${styles.badgeGreen}`}>Client-Safe Draft</span>
          </div>
          <p className={styles.kpiHint}>
            Auto-compiled from verified progress, approved forecast date, and client decisions only.
            Excludes budgets, internal costs, margins, and internal-only files.
          </p>

          <form action={saveAction} style={{ display: 'grid', gap: '12px' }}>
            <input type="hidden" name="pm_project_id" value={detail.pm.id} />
            <input type="hidden" name="verified_pct" value={String(prog.verifiedPct)} />
            <input type="hidden" name="planned_pct" value={String(prog.plannedPct)} />
            <input
              type="hidden"
              name="forecast_finish"
              value={detail.pm.forecast_finish_date ?? ''}
            />

            <label className={styles.field}>
              Weekly Summary Message (editable before approving/sending)
              <textarea
                name="summary_text"
                rows={6}
                required
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                style={{
                  padding: '10px 12px',
                  border: '1px solid #d6d4cb',
                  borderRadius: '8px',
                  font: 'inherit',
                  lineHeight: 1.5,
                  resize: 'vertical',
                }}
              />
            </label>

            <div className={styles.fieldGrid}>
              <label className={styles.field}>
                Recipient Name / Email
                <input
                  name="recipient"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="e.g. Mr. & Mrs. Reyes"
                />
              </label>
              <label className={styles.field}>
                Delivery Channel
                <select
                  name="channel"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                >
                  <option value="Messenger">Messenger</option>
                  <option value="Viber">Viber</option>
                  <option value="Email">Email</option>
                  <option value="Printed PDF">Printed PDF</option>
                </select>
              </label>
            </div>

            <div className={styles.actions}>
              <button
                type="button"
                className={styles.btnOutline}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(draftText);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  } catch {
                    setCopied(false);
                  }
                }}
              >
                {copied ? 'Copied!' : 'Copy Client Text'}
              </button>
              <button
                type="button"
                className={styles.btnOutline}
                onClick={() => setDraftText(generatedClientText)}
              >
                Reset to Auto-Draft
              </button>
              {canEdit && (
                <>
                  <button
                    type="submit"
                    name="mark_delivered"
                    value="false"
                    className={styles.btnOutline}
                    disabled={savePending}
                  >
                    Approve Draft Only
                  </button>
                  <button
                    type="submit"
                    name="mark_delivered"
                    value="true"
                    className={styles.btnPrimary}
                    disabled={savePending}
                  >
                    {savePending ? 'Logging…' : 'Log as Sent to Client'}
                  </button>
                </>
              )}
            </div>
          </form>

          {clientApprovedFiles.length > 0 && (
            <div style={{ fontSize: '0.82rem', color: '#5b5a52', paddingTop: '6px', borderTop: '1px solid #eceae2' }}>
              <strong>Client-approved current attachments ({clientApprovedFiles.length}):</strong>{' '}
              {clientApprovedFiles.map((f) => `${f.sheet_no} (${f.revision_no})`).join(', ')}
            </div>
          )}
        </section>
      </div>

      {/* Delivery Log */}
      <section className={styles.panel}>
        <h2>Client Weekly Update History &amp; Delivery Log</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Cutoff Date</th>
                <th>Progress Snapshot</th>
                <th>Summary Excerpt</th>
                <th>Recipient &amp; Channel</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {detail.clientUpdates.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '20px' }}>
                    No client weekly updates logged yet.
                  </td>
                </tr>
              ) : (
                detail.clientUpdates.map((u) => (
                  <tr key={u.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatShortDate(u.cutoff_date)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {u.verified_pct}% vs {u.planned_pct}% planned
                      {u.forecast_finish && (
                        <div className={styles.kpiHint}>Forecast: {u.forecast_finish}</div>
                      )}
                    </td>
                    <td style={{ maxWidth: '420px' }}>{u.summary_text}</td>
                    <td>
                      {u.recipient || 'Client'} · {u.channel || '—'}
                    </td>
                    <td>
                      <span
                        className={`${styles.badge} ${
                          u.status === 'delivered' ? styles.badgeGreen : styles.badgeAmber
                        }`}
                      >
                        {u.status}
                      </span>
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
