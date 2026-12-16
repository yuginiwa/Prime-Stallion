import Link from 'next/link';
import { formatPhp, formatShortDate } from '@/domain/cashflow';
import { RUN_STATUS_LABELS, reconcilePartialPaydaySettlement } from '@/domain/payroll';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getPayrollDataset } from '@/lib/payroll/dal';
import styles from '@/app/estimates/estimates.module.css';
import inv from '@/app/inventory/inventory.module.css';

export const dynamic = 'force-dynamic';

export default async function PayrollOverviewPage() {
  const session = await requireCashflowSession({ nextPath: '/payroll' });
  const isPayrollStaff = session.profile.role === 'admin' || session.profile.role === 'encoder';
  const dataset = await getPayrollDataset({
    userId: session.userId,
    includeRestrictedFinancials: isPayrollStaff,
  });
  const todayIso = getManilaTodayIso();

  // Distinct company-wide headcount on site today (worker visiting 2 sites counts ONCE!)
  const todaySegments = dataset.segments.filter((s) => s.work_date === todayIso);
  const distinctOnSiteToday = new Set(todaySegments.map((s) => s.worker_id)).size;
  const siteVisitsToday = todaySegments.length;

  const missingCheckouts = dataset.segments.filter((s) => s.is_missing_checkout);
  const openExceptions = dataset.segments.filter((s) =>
    ['needs_confirmation', 'pending_review', 'disputed'].includes(s.review_status),
  );
  const openDisputes = dataset.disputes.filter((d) => d.status !== 'resolved');

  const latestRun = dataset.runs[0] ?? null;
  const settlement = reconcilePartialPaydaySettlement(
    dataset.payments.map((p) => ({
      id: p.id,
      expectedCents: p.expected_amount_cents,
      status: p.status,
    })),
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Payroll &amp; attendance — Needs attention</h1>
          <p className={styles.pageSub}>
            Asia/Manila · {formatShortDate(todayIso)} · Record actual crew hours once, verify
            exceptions, approve with two-person separation, and match settled wages to Cash Flow.
          </p>
        </div>

        <div className={styles.actions}>
          <Link href="/attendance/today" className={styles.btnPrimary}>
            Open crew list ›
          </Link>
          <Link href="/attendance/review" className={styles.btnOutline}>
            Check exceptions ({openExceptions.length})
          </Link>
        </div>
      </div>

      {!dataset.schemaReady && (
        <div className={styles.statusWarn} role="status">
          <strong>Database migration required:</strong> Run{' '}
          <code>supabase/migrations/012_payroll_attendance_schema.sql</code> in Supabase SQL Editor
          to enable attendance tracking, payroll runs, settlement proof, and private payslips.
        </div>
      )}

      {dataset.schemaReady && dataset.workers.length === 0 && (
        <div className={inv.goldBanner} style={{ marginBottom: '18px' }}>
          <div>
            <h3>Set up your crew roster &amp; verified pay rules</h3>
            <p>
              Register your employees, dated pay rates, active site assignments, and Philippine
              NWPC/DOLE rule references in Settings before recording daily attendance.
            </p>
          </div>
          {isPayrollStaff && (
            <Link href="/payroll/settings" className={styles.btnPrimary}>
              Open Payroll Settings ›
            </Link>
          )}
        </div>
      )}

      {/* Role-Aware Needs Attention KPIs */}
      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>On site today (distinct people)</span>
          <strong className={styles.kpiValue}>{distinctOnSiteToday}</strong>
          <span className={styles.kpiHint}>
            {siteVisitsToday} site visit(s) across {dataset.workers.filter((w) => w.is_active).length} active workers
          </span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Attendance exceptions</span>
          <strong className={`${styles.kpiValue} ${openExceptions.length > 0 ? styles.warn : ''}`}>
            {openExceptions.length}
          </strong>
          <span className={styles.kpiHint}>
            {missingCheckouts.length} missing checkout(s) · {openDisputes.length} open dispute(s)
          </span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Latest pay run</span>
          <strong className={styles.kpiValue}>
            {latestRun ? RUN_STATUS_LABELS[latestRun.status] : 'None yet'}
          </strong>
          <span className={styles.kpiHint}>
            {latestRun
              ? `${latestRun.run_ref} · ${latestRun.period_start} to ${latestRun.period_end}`
              : 'Prepare run in Pay Runs'}
          </span>
        </article>

        {isPayrollStaff ? (
          <article className={styles.panel}>
            <span className={styles.kpiLabel}>Outstanding settlement due</span>
            <strong className={`${styles.kpiValue} ${settlement.outstandingTotalCents > 0 ? styles.warn : styles.positive}`}>
              {formatPhp(settlement.outstandingTotalCents)}
            </strong>
            <span className={styles.kpiHint}>
              Settled: {formatPhp(settlement.settledTotalCents)} · Retryable failures:{' '}
              {settlement.retryableIds.length}
            </span>
          </article>
        ) : (
          <article className={styles.panel}>
            <span className={styles.kpiLabel}>My private statements</span>
            <strong className={styles.kpiValue}>{dataset.statements.length}</strong>
            <span className={styles.kpiHint}>
              <Link href="/me/payslips" style={{ color: 'inherit' }}>
                Open My Payslips ›
              </Link>
            </span>
          </article>
        )}
      </section>

      {/* Role-Specific Action Cards */}
      <section className={inv.queueGrid}>
        <Link href="/attendance/today" className={inv.queueMini}>
          <span className={inv.queueMiniLabel}>Foreman · Phone</span>
          <strong className={inv.queueMiniVal}>Daily crew list</strong>
          <span className={inv.queueMiniHint}>
            Record actual punches, breaks, site transfers &amp; rain standby (no pay rates shown)
          </span>
        </Link>

        <Link href="/attendance/review" className={inv.queueMini}>
          <span className={inv.queueMiniLabel}>Site Engineer</span>
          <strong className={inv.queueMiniVal}>Verify exceptions</strong>
          <span className={inv.queueMiniHint}>
            Resolve missing checkouts, site overlaps, and unapproved extra hours
          </span>
        </Link>

        <Link href="/payroll/runs" className={inv.queueMini}>
          <span className={inv.queueMiniLabel}>Payroll Officer</span>
          <strong className={inv.queueMiniVal}>Pay runs &amp; splits</strong>
          <span className={inv.queueMiniHint}>
            Calculate multi-site statements, enforce two-person approval &amp; lock cutoffs
          </span>
        </Link>

        <Link href="/payroll/payments" className={inv.queueMini}>
          <span className={inv.queueMiniLabel}>Finance</span>
          <strong className={inv.queueMiniVal}>Settlement &amp; proof</strong>
          <span className={inv.queueMiniHint}>
            Release payments, reconcile failed rows &amp; match settled wages to Cash Flow
          </span>
        </Link>
      </section>

      {/* Official Printable A4 Field & Private Forms */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Official A4 printable payroll &amp; attendance forms</h2>
        </div>
        <div className={styles.actions}>
          <a
            href={`/api/payroll/forms/daily-attendance?date=${todayIso}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            01 Daily Crew Attendance (Site Copy)
          </a>
          <a
            href="/api/payroll/forms/time-review"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            02 Time Correction &amp; OT Review
          </a>
          <a
            href="/api/payroll/forms/payslip"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            03 Individual Payslip (Private)
          </a>
          <a
            href="/api/payroll/forms/cash-ack"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            04 Cash Payroll Acknowledgment
          </a>
          <a href="/api/payroll/export?kind=attendance" className={styles.btnOutline}>
            Export Attendance CSV
          </a>
          {isPayrollStaff && (
            <a href="/api/payroll/export?kind=register" className={styles.btnOutline}>
              Export Payroll Register CSV
            </a>
          )}
        </div>
      </section>
    </>
  );
}
