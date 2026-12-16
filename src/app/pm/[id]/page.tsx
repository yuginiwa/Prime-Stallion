import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatPhp, formatShortDate } from '@/domain/cashflow';
import {
  OPERATIONAL_STAGE_LABELS,
  computeCommercialSummary,
  computeForecastDelayDays,
  computeProjectProgress,
  findOutdatedDrawingTasks,
} from '@/domain/pm';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getPmProjectDetail } from '@/lib/pm/dal';
import styles from '@/app/estimates/estimates.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Project Overview' };

type Props = { params: Promise<{ id: string }> };

export default async function PmProjectOverviewPage({ params }: Props) {
  const { id } = await params;
  const [, detail] = await Promise.all([
    requireCashflowSession({ nextPath: `/pm/${id}` }),
    getPmProjectDetail(id, `/pm/${id}`),
  ]);

  if (!detail) notFound();

  const prog = computeProjectProgress(detail.tasks);
  const delayDays = computeForecastDelayDays(
    detail.pm.agreed_finish_date,
    detail.pm.forecast_finish_date,
  );
  const commercial = computeCommercialSummary({
    signedContractCents: detail.financePosition.approvedContractCents,
    approvedBudgetCents: detail.financePosition.approvedBudgetCents,
    paidCents: detail.financePosition.spentCents,
    openCommitmentsCents: detail.financePosition.unpaidCommitmentsCents,
    remainingUncommittedCents: detail.pm.remaining_uncommitted_cents,
  });

  const pendingLines = detail.reportLines.filter((l) => l.status === 'pending_review').length;
  const openIssues = detail.issues.filter((i) => i.status === 'open');
  const outdatedDrawings = findOutdatedDrawingTasks(detail.tasks, detail.drawings);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>{detail.cf.name}</h1>
          <p className={styles.pageSub}>
            {detail.cf.code} · {detail.pm.municipality || detail.cf.location || 'Site'} · Stage:{' '}
            <strong>{OPERATIONAL_STAGE_LABELS[detail.pm.operational_stage]}</strong> · Baseline 0
            {detail.pm.baseline_version}
          </p>
        </div>

        <div className={styles.actions}>
          <Link href={`/cashflow/projects/${detail.cf.id}`} className={styles.btnOutline}>
            View project finances ›
          </Link>
          <Link href={`/pm/${detail.pm.id}/diary`} className={styles.btnPrimary}>
            + Daily Site Report
          </Link>
        </div>
      </div>

      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Verified progress</span>
          <strong className={styles.kpiValue}>{prog.verifiedPct}%</strong>
          <span className={styles.kpiHint}>
            {prog.plannedPct}% planned ({prog.variancePp >= 0 ? `+${prog.variancePp}` : prog.variancePp} pp)
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Forecast completion</span>
          <strong className={`${styles.kpiValue} ${delayDays && delayDays > 0 ? styles.negative : ''}`}>
            {detail.pm.forecast_finish_date ? formatShortDate(detail.pm.forecast_finish_date) : 'Pending'}
          </strong>
          <span className={styles.kpiHint}>
            Agreed: {detail.pm.agreed_finish_date || 'Not set'}
            {delayDays && delayDays > 0 ? ` · ${delayDays} days late` : ''}
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Reports awaiting review</span>
          <strong className={`${styles.kpiValue} ${pendingLines > 0 ? styles.warn : ''}`}>
            {pendingLines}
          </strong>
          <span className={styles.kpiHint}>
            <Link href={`/pm/${detail.pm.id}/diary`} style={{ color: 'inherit' }}>
              Verify quantities in diary ›
            </Link>
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Cost forecast vs budget</span>
          <strong
            className={`${styles.kpiValue} ${
              commercial.forecastVarianceCents > 0 ? styles.negative : styles.positive
            }`}
          >
            {commercial.forecastVarianceCents > 0
              ? `${formatPhp(commercial.forecastVarianceCents, { wholeOnly: true })} over`
              : formatPhp(commercial.forecastFinalCostCents, { wholeOnly: true })}
          </strong>
          <span className={styles.kpiHint}>
            <Link href={`/pm/${detail.pm.id}/commercial`} style={{ color: 'inherit' }}>
              Open commercial review ›
            </Link>
          </span>
        </article>
      </section>

      {outdatedDrawings.length > 0 && (
        <div className={styles.statusWarn} role="status">
          <strong>Superseded drawing alert:</strong> {outdatedDrawings.length} open task(s) still
          reference an older drawing revision (
          {outdatedDrawings.map((d) => `${d.taskCode} uses ${d.sheetNo} ${d.taskRev} vs current ${d.currentRev}`).join('; ')}
          ).
        </div>
      )}

      <div className={styles.fieldGrid}>
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Open Issues &amp; Decisions ({openIssues.length})</h2>
            <Link href={`/pm/${detail.pm.id}/issues`} className={`${styles.btnOutline} ${styles.btnSmall}`}>
              Manage issues ›
            </Link>
          </div>
          {openIssues.length === 0 ? (
            <p className={styles.kpiHint}>No open site issues or delivery risks.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '8px', fontSize: '0.88rem' }}>
              {openIssues.slice(0, 5).map((iss) => (
                <li key={iss.id}>
                  <strong>{iss.title}</strong> — {iss.owner_name || 'Unassigned'}
                  {iss.due_date ? ` (Due ${iss.due_date})` : ''}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Quick Operations Links</h2>
          </div>
          <div className={styles.actions}>
            <Link href={`/pm/${detail.pm.id}/schedule`} className={styles.btnOutline}>
              Gantt Schedule
            </Link>
            <Link href={`/pm/${detail.pm.id}/diary`} className={styles.btnOutline}>
              Site Diary
            </Link>
            <Link href={`/pm/${detail.pm.id}/issues`} className={styles.btnOutline}>
              Materials &amp; Deliveries
            </Link>
            <Link href={`/pm/${detail.pm.id}/commercial`} className={styles.btnOutline}>
              Costs &amp; Milestones
            </Link>
            <Link href={`/pm/${detail.pm.id}/files`} className={styles.btnOutline}>
              Drawings Register
            </Link>
            <Link href={`/pm/${detail.pm.id}/reports`} className={styles.btnOutline}>
              Weekly Client Update
            </Link>
            <Link href={`/pm/${detail.pm.id}/turnover`} className={styles.btnOutline}>
              Turnover Punch List
            </Link>
            <Link href={`/quantities?project=${detail.cf.id}`} className={styles.btnOutline}>
              BOQ &amp; BOM ›
            </Link>
            <Link href={`/procurement?project=${detail.cf.id}`} className={styles.btnOutline}>
              Procurement ›
            </Link>
            <Link href={`/inventory?project=${detail.cf.id}`} className={styles.btnOutline}>
              Inventory ›
            </Link>
            <Link href={`/attendance/today?project=${detail.cf.id}`} className={styles.btnOutline}>
              Crew Attendance ›
            </Link>
            <Link href={`/daily-reports?project=${detail.cf.id}`} className={styles.btnOutline}>
              Daily Reports ›
            </Link>
            <Link href={`/after-sales?project=${detail.cf.id}`} className={styles.btnOutline}>
              Warranty &amp; After-Sales ›
            </Link>
            <Link href={`/admin/client-access?project=${detail.cf.id}`} className={styles.btnOutline}>
              Client Portal Access ›
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
