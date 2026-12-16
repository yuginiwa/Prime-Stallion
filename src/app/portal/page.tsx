import Link from 'next/link';
import { logoutAction } from '@/app/login/actions';
import { formatManilaDateReadable } from '@/domain/cashflow';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import styles from './portal.module.css';

export const dynamic = 'force-dynamic';

export default async function InternalToolsHubPage() {
  const session = await requireCashflowSession({ nextPath: '/portal' });
  const todayIso = getManilaTodayIso();
  const supabase = await createSupabaseServerClient();

  let activeProjectsCount = 0;
  let activeAccountsCount = 0;
  let totalEstimatesCount = 0;
  let reviewEstimatesCount = 0;
  let estimatesReady = false;
  let totalQuotationsCount = 0;
  let reviewQuotationsCount = 0;
  let quotationsReady = false;
  let activePmSitesCount = 0;
  let pmPendingReportsCount = 0;
  let pmReady = false;
  let totalQtySetsCount = 0;
  let reviewQtySetsCount = 0;
  let qtyReady = false;
  let openProcRequestsCount = 0;
  let openProcOrdersCount = 0;
  let procReady = false;
  let invTrackedItemsCount = 0;
  let invToolsOutCount = 0;
  let invReady = false;
  let payWorkersCount = 0;
  let payOpenExceptionsCount = 0;
  let payReady = false;
  let dcrTotalCount = 0;
  let dcrPendingReviewCount = 0;
  let dcrReady = false;

  if (supabase) {
    const [
      projRes,
      accRes,
      estRes,
      qtnRes,
      pmRes,
      pmRepRes,
      qtyRes,
      prRes,
      poRes,
      invItemRes,
      invToolRes,
      payWorkerRes,
      payExcRes,
      dcrRes,
      dcrPendRes,
    ] = await Promise.all([
        supabase
          .from('cf_projects')
          .select('id, status, is_archived')
          .eq('status', 'active'),
        supabase.from('accounts').select('id').eq('is_archived', false),
        supabase
          .from('est_estimates')
          .select('id, latest_status')
          .eq('is_archived', false),
        supabase
          .from('qtn_quotations')
          .select('id, latest_status')
          .eq('is_archived', false),
        supabase
          .from('pm_projects')
          .select('id, operational_stage')
          .in('operational_stage', ['active', 'for_turnover', 'planned']),
        supabase
          .from('pm_report_lines')
          .select('id')
          .eq('status', 'pending_review'),
        supabase
          .from('qty_sets')
          .select('id, latest_status')
          .eq('is_archived', false),
        supabase
          .from('proc_requests')
          .select('id, status')
          .in('status', ['draft', 'submitted', 'approved', 'partially_ordered']),
        supabase
          .from('proc_orders')
          .select('id, status')
          .in('status', ['awaiting_approval', 'approved', 'issued', 'acknowledged']),
        supabase.from('inv_items').select('id').eq('is_active', true),
        supabase
          .from('inv_tools')
          .select('id, status')
          .in('status', ['checked_out', 'under_inspection', 'missing']),
        supabase.from('pay_workers').select('id').eq('is_active', true),
        supabase
          .from('pay_time_segments')
          .select('id')
          .in('review_status', ['needs_confirmation', 'pending_review', 'disputed']),
        supabase.from('dcr_reports').select('id'),
        supabase
          .from('dcr_reports')
          .select('id')
          .in('status', ['submitted', 'in_review', 'partially_verified', 'returned']),
      ]);

    if (!projRes.error && projRes.data) {
      activeProjectsCount = projRes.data.filter(
        (p) => !(p as { is_archived?: boolean }).is_archived,
      ).length;
    }
    if (!accRes.error && accRes.data) {
      activeAccountsCount = accRes.data.length;
    }
    if (!estRes.error && estRes.data) {
      estimatesReady = true;
      totalEstimatesCount = estRes.data.length;
      reviewEstimatesCount = estRes.data.filter(
        (e) => e.latest_status === 'in_review',
      ).length;
    }
    if (!qtnRes.error && qtnRes.data) {
      quotationsReady = true;
      totalQuotationsCount = qtnRes.data.length;
      reviewQuotationsCount = qtnRes.data.filter(
        (q) => q.latest_status === 'in_review',
      ).length;
    }
    if (!pmRes.error && pmRes.data) {
      pmReady = true;
      activePmSitesCount = pmRes.data.length;
      pmPendingReportsCount = pmRepRes.data?.length ?? 0;
    }
    if (!qtyRes.error && qtyRes.data) {
      qtyReady = true;
      totalQtySetsCount = qtyRes.data.length;
      reviewQtySetsCount = qtyRes.data.filter(
        (q) => q.latest_status === 'in_review',
      ).length;
    }
    if (!prRes.error && prRes.data) {
      procReady = true;
      openProcRequestsCount = prRes.data.length;
      openProcOrdersCount = poRes.data?.length ?? 0;
    }
    if (!invItemRes.error && invItemRes.data) {
      invReady = true;
      invTrackedItemsCount = invItemRes.data.length;
      invToolsOutCount = invToolRes.data?.length ?? 0;
    }
    if (!payWorkerRes.error && payWorkerRes.data) {
      payReady = true;
      payWorkersCount = payWorkerRes.data.length;
      payOpenExceptionsCount = payExcRes.data?.length ?? 0;
    }
    if (!dcrRes.error && dcrRes.data) {
      dcrReady = true;
      dcrTotalCount = dcrRes.data.length;
      dcrPendingReviewCount = dcrPendRes.data?.length ?? 0;
    }
  }

  const isAdmin = session.profile.role === 'admin';

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link href="/portal" className={styles.brand}>
            <span>PRIME STALLION</span>
            <span className={styles.brandDivider} aria-hidden="true" />
            <span className={styles.brandSub}>Internal Tools</span>
          </Link>

          <div className={styles.userBar}>
            <div className={styles.userMeta}>
              <strong>{session.profile.full_name}</strong>
              <span className={styles.rolePill}>
                {session.profile.role}
                {session.mfaEnrolled ? ' · 2FA' : ''}
              </span>
            </div>
            <form action={logoutAction}>
              <button type="submit" className={styles.signOutBtn}>
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.hero}>
          <div>
            <p className={styles.kicker}>Prime Stallion Workspace · {formatManilaDateReadable(todayIso)}</p>
            <h1>Internal Tools &amp; Operations</h1>
            <p className={styles.heroSub}>
              Choose a module below to open it in this window. Preliminary cost estimates stay
              strictly separate from live project contracts and the cash flow ledger.
            </p>
          </div>
        </div>

        <section aria-labelledby="primary-tools-heading">
          <p id="primary-tools-heading" className={styles.sectionLabel}>
            Active Operations Modules
          </p>
          <div className={styles.toolGrid}>
            <Link href="/cashflow" className={`${styles.toolCard} ${styles.toolCardPrimary}`}>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolTop}>
                  <h2 className={styles.toolTitle}>Cash Flow Monitoring</h2>
                  <span className={styles.toolBadge}>Live Ledger</span>
                </div>
                <p className={styles.toolDesc}>
                  Track live bank accounts and dedicated site wallets, 7/30/60-day cash forecasts,
                  shortfall alerts, project billing &amp; retention, receipts, and A4 cash statements.
                </p>
              </div>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolStats}>
                  <span>
                    Active projects: <strong>{activeProjectsCount}</strong>
                  </span>
                  <span>
                    Active accounts: <strong>{activeAccountsCount}</strong>
                  </span>
                </div>
                <span className={styles.toolAction}>
                  <span>Open Cash Flow</span>
                  <span aria-hidden="true">→</span>
                </span>
              </div>
            </Link>

            <Link href="/estimates" className={`${styles.toolCard} ${styles.toolCardPrimary}`}>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolTop}>
                  <h2 className={styles.toolTitle}>Construction Cost Estimator</h2>
                  <span className={`${styles.toolBadge} ${styles.toolBadgeGold}`}>
                    Pre-Construction
                  </span>
                </div>
                <p className={styles.toolDesc}>
                  Calculate preliminary residential build estimates by floor area or client budget,
                  compare Bare / Standard / Elegant finishes, manage scope &amp; revisions, and draft
                  Taglish Messenger replies.
                </p>
              </div>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolStats}>
                  {estimatesReady ? (
                    <>
                      <span>
                        Saved estimates: <strong>{totalEstimatesCount}</strong>
                      </span>
                      <span>
                        Awaiting review: <strong>{reviewEstimatesCount}</strong>
                      </span>
                    </>
                  ) : (
                    <span>Quick calculator ready · Run migration 004 to persist estimates</span>
                  )}
                </div>
                <span className={styles.toolAction}>
                  <span>Open Cost Estimator</span>
                  <span aria-hidden="true">→</span>
                </span>
              </div>
            </Link>

            <Link href="/quotations" className={`${styles.toolCard} ${styles.toolCardPrimary}`}>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolTop}>
                  <h2 className={styles.toolTitle}>Quotation Generator</h2>
                  <span className={`${styles.toolBadge} ${styles.toolBadgeGold}`}>
                    Client Proposals
                  </span>
                </div>
                <p className={styles.toolDesc}>
                  Turn approved estimates or templates into 3-page client proposals with optional
                  additions, provisional allowances, milestone payment schedules, approval locks, and
                  contract-to-project handoff.
                </p>
              </div>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolStats}>
                  {quotationsReady ? (
                    <>
                      <span>
                        Quotations: <strong>{totalQuotationsCount}</strong>
                      </span>
                      <span>
                        Awaiting review: <strong>{reviewQuotationsCount}</strong>
                      </span>
                    </>
                  ) : (
                    <span>Proposal studio ready · Run migration 005 to persist quotations</span>
                  )}
                </div>
                <span className={styles.toolAction}>
                  <span>Open Quotations</span>
                  <span aria-hidden="true">→</span>
                </span>
              </div>
            </Link>

            <Link href="/pm" className={`${styles.toolCard} ${styles.toolCardPrimary}`}>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolTop}>
                  <h2 className={styles.toolTitle}>Project Management</h2>
                  <span className={styles.toolBadge}>Site Operations</span>
                </div>
                <p className={styles.toolDesc}>
                  Connect signed scope to site schedules &amp; Gantt forecasts, mobile daily site
                  diaries, engineer quantity verification, material deliveries, cost overrun review,
                  billing evidence, and turnover punch lists.
                </p>
              </div>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolStats}>
                  {pmReady ? (
                    <>
                      <span>
                        Active sites: <strong>{activePmSitesCount}</strong>
                      </span>
                      <span>
                        Reports to review: <strong>{pmPendingReportsCount}</strong>
                      </span>
                    </>
                  ) : (
                    <span>Operations console ready · Run migration 006 to persist sites</span>
                  )}
                </div>
                <span className={styles.toolAction}>
                  <span>Open Project Management</span>
                  <span aria-hidden="true">→</span>
                </span>
              </div>
            </Link>

            <Link href="/quantities" className={`${styles.toolCard} ${styles.toolCardPrimary}`}>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolTop}>
                  <h2 className={styles.toolTitle}>BOQ &amp; BOM Generator</h2>
                  <span className={`${styles.toolBadge} ${styles.toolBadgeGold}`}>
                    Takeoff &amp; Procurement
                  </span>
                </div>
                <p className={styles.toolDesc}>
                  Turn checked room &amp; drawing measurements into internal cost BOQs, client-safe
                  BOQs, consolidated material pack BOMs, supply-netted purchase requests, and R01/R02
                  revision diffs.
                </p>
              </div>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolStats}>
                  {qtyReady ? (
                    <>
                      <span>
                        Quantity packages: <strong>{totalQtySetsCount}</strong>
                      </span>
                      <span>
                        Awaiting review: <strong>{reviewQtySetsCount}</strong>
                      </span>
                    </>
                  ) : (
                    <span>BOQ &amp; BOM studio ready · Run migration 007 to persist takeoffs</span>
                  )}
                </div>
                <span className={styles.toolAction}>
                  <span>Open BOQ &amp; BOM</span>
                  <span aria-hidden="true">→</span>
                </span>
              </div>
            </Link>

            <Link href="/procurement" className={`${styles.toolCard} ${styles.toolCardPrimary}`}>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolTop}>
                  <h2 className={styles.toolTitle}>Procurement Management</h2>
                  <span className={styles.toolBadge}>Buying &amp; Receiving</span>
                </div>
                <p className={styles.toolDesc}>
                  Convert BOM requests into comparable supplier RFQs, approve Purchase Orders (A4
                  PDF), receive partial deliveries on mobile, run three-way invoice matches, and
                  sync clean commitments to Cash Flow.
                </p>
              </div>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolStats}>
                  {procReady ? (
                    <>
                      <span>
                        Open requests: <strong>{openProcRequestsCount}</strong>
                      </span>
                      <span>
                        Active orders: <strong>{openProcOrdersCount}</strong>
                      </span>
                    </>
                  ) : (
                    <span>Procurement console ready · Run migration 009 to persist orders</span>
                  )}
                </div>
                <span className={styles.toolAction}>
                  <span>Open Procurement</span>
                  <span aria-hidden="true">→</span>
                </span>
              </div>
            </Link>

            <Link href="/inventory" className={`${styles.toolCard} ${styles.toolCardPrimary}`}>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolTop}>
                  <h2 className={styles.toolTitle}>Inventory Management</h2>
                  <span className={`${styles.toolBadge} ${styles.toolBadgeGold}`}>
                    Stock &amp; Tools
                  </span>
                </div>
                <p className={styles.toolDesc}>
                  Track site store and warehouse balances by lot, reserve stock to tasks, issue and
                  return materials on mobile, manage inter-site transfers, tool custody, and blind
                  physical counts.
                </p>
              </div>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolStats}>
                  {invReady ? (
                    <>
                      <span>
                        Materials tracked: <strong>{invTrackedItemsCount}</strong>
                      </span>
                      <span>
                        Tools out / held: <strong>{invToolsOutCount}</strong>
                      </span>
                    </>
                  ) : (
                    <span>Inventory console ready · Run migration 010 to persist stock</span>
                  )}
                </div>
                <span className={styles.toolAction}>
                  <span>Open Inventory</span>
                  <span aria-hidden="true">→</span>
                </span>
              </div>
            </Link>

            <Link href="/payroll" className={`${styles.toolCard} ${styles.toolCardPrimary}`}>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolTop}>
                  <h2 className={styles.toolTitle}>Payroll &amp; Attendance</h2>
                  <span className={styles.toolBadge}>Crew &amp; Wages</span>
                </div>
                <p className={styles.toolDesc}>
                  Record daily crew attendance on mobile, verify multi-site hours &amp; overtime,
                  run two-person approved pay runs with project splits, settle payments with Cash
                  Flow proof, and deliver private payslips.
                </p>
              </div>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolStats}>
                  {payReady ? (
                    <>
                      <span>
                        Active workers: <strong>{payWorkersCount}</strong>
                      </span>
                      <span>
                        Time exceptions: <strong>{payOpenExceptionsCount}</strong>
                      </span>
                    </>
                  ) : (
                    <span>Payroll console ready · Run migration 012 to persist attendance</span>
                  )}
                </div>
                <span className={styles.toolAction}>
                  <span>Open Payroll &amp; Attendance</span>
                  <span aria-hidden="true">→</span>
                </span>
              </div>
            </Link>

            <Link href="/daily-reports" className={`${styles.toolCard} ${styles.toolCardPrimary}`}>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolTop}>
                  <h2 className={styles.toolTitle}>Daily Construction Reports</h2>
                  <span className={`${styles.toolBadge} ${styles.toolBadgeGold}`}>
                    Site Diary &amp; Progress
                  </span>
                </div>
                <p className={styles.toolDesc}>
                  Capture daily site work claims, weather disruptions, and photo evidence on
                  mobile; run split engineer verifications, internal A4 site reports, and
                  client-safe progress updates.
                </p>
              </div>
              <div style={{ display: 'grid', gap: '12px' }}>
                <div className={styles.toolStats}>
                  {dcrReady ? (
                    <>
                      <span>
                        Reports filed: <strong>{dcrTotalCount}</strong>
                      </span>
                      <span>
                        Awaiting review: <strong>{dcrPendingReviewCount}</strong>
                      </span>
                    </>
                  ) : (
                    <span>Site diary inbox ready · Run migration 013 to persist reports</span>
                  )}
                </div>
                <span className={styles.toolAction}>
                  <span>Open Daily Reports</span>
                  <span aria-hidden="true">→</span>
                </span>
              </div>
            </Link>
          </div>
        </section>

        <section aria-labelledby="admin-tools-heading">
          <p id="admin-tools-heading" className={styles.sectionLabel}>
            Account &amp; Governance
          </p>
          <div className={styles.utilityGrid}>
            <Link href="/cashflow/security" className={styles.utilityCard}>
              <h3 className={styles.utilityTitle}>
                <span>Security &amp; 2FA</span>
                <span aria-hidden="true">›</span>
              </h3>
              <p className={styles.utilityDesc}>
                Enroll Authenticator App two-factor verification ({session.mfaEnrolled ? 'Enabled' : 'Not enrolled'})
                and update your password.
              </p>
            </Link>

            {isAdmin && (
              <Link href="/estimates/settings/rates" className={styles.utilityCard}>
                <h3 className={styles.utilityTitle}>
                  <span>Estimator Rate Library</span>
                  <span aria-hidden="true">›</span>
                </h3>
                <p className={styles.utilityDesc}>
                  Publish approved ₱/m² selling rates by municipality, manage finish specification
                  sheets, and retire outdated pricing versions.
                </p>
              </Link>
            )}

            {isAdmin && (
              <Link href="/quotations/settings" className={styles.utilityCard}>
                <h3 className={styles.utilityTitle}>
                  <span>Quotation Templates &amp; Rules</span>
                  <span aria-hidden="true">›</span>
                </h3>
                <p className={styles.utilityDesc}>
                  Configure residential &amp; external-works templates, approved tax policies, and
                  payment milestone defaults.
                </p>
              </Link>
            )}

            {isAdmin && (
              <Link href="/quantities/library" className={styles.utilityCard}>
                <h3 className={styles.utilityTitle}>
                  <span>BOQ &amp; BOM Rate Library</span>
                  <span aria-hidden="true">›</span>
                </h3>
                <p className={styles.utilityDesc}>
                  Manage approved material specifications, pack sizes, waste factors, supplier
                  quotes with expiry dates, and trade templates.
                </p>
              </Link>
            )}

            {isAdmin && (
              <Link href="/inventory/settings" className={styles.utilityCard}>
                <h3 className={styles.utilityTitle}>
                  <span>Inventory Locations &amp; Catalog</span>
                  <span aria-hidden="true">›</span>
                </h3>
                <p className={styles.utilityDesc}>
                  Configure warehouses, site stores, material pack conversions, ownership controls,
                  and minimum stock thresholds.
                </p>
              </Link>
            )}

            <Link href="/me/payslips" className={styles.utilityCard}>
              <h3 className={styles.utilityTitle}>
                <span>My Payslips &amp; Time</span>
                <span aria-hidden="true">›</span>
              </h3>
              <p className={styles.utilityDesc}>
                View your own verified attendance logs, private pay statements, payment status, and
                report any discrepancy.
              </p>
            </Link>

            {isAdmin && (
              <Link href="/payroll/settings" className={styles.utilityCard}>
                <h3 className={styles.utilityTitle}>
                  <span>Payroll Roster, Rates &amp; Rules</span>
                  <span aria-hidden="true">›</span>
                </h3>
                <p className={styles.utilityDesc}>
                  Manage worker profiles, dated rate versions, pay rule references, cash advances,
                  and site access assignments.
                </p>
              </Link>
            )}

            {isAdmin && (
              <Link href="/cashflow/admin" className={styles.utilityCard}>
                <h3 className={styles.utilityTitle}>
                  <span>Team Access &amp; Audit Trail</span>
                  <span aria-hidden="true">›</span>
                </h3>
                <p className={styles.utilityDesc}>
                  Manage Admin, Encoder, and Viewer roles, deactivate former accounts, and inspect
                  immutable audit logs.
                </p>
              </Link>
            )}
          </div>
        </section>

        <section aria-labelledby="roadmap-tools-heading">
          <p id="roadmap-tools-heading" className={styles.sectionLabel}>
            Connected Modules (Planned)
          </p>
          <div className={styles.utilityGrid}>
            <article className={`${styles.utilityCard} ${styles.utilityCardMuted}`}>
              <h3 className={styles.utilityTitle}>
                <span>Ocular Site Visits</span>
                <span className={`${styles.toolBadge} ${styles.toolBadgeMuted}`}>Phase 2</span>
              </h3>
              <p className={styles.utilityDesc}>
                Schedule terrain, access, and existing-structure verification tasks linked directly
                from Cost Estimator inquiries.
              </p>
            </article>
            <article className={`${styles.utilityCard} ${styles.utilityCardMuted}`}>
              <h3 className={styles.utilityTitle}>
                <span>Calibrated PDF Takeoff</span>
                <span className={`${styles.toolBadge} ${styles.toolBadgeMuted}`}>Phase 5</span>
              </h3>
              <p className={styles.utilityDesc}>
                Calibrate architectural PDF plans on-screen with dual-reference scale checks to
                suggest room dimensions directly into BOQ &amp; BOM.
              </p>
            </article>
          </div>
        </section>
      </main>
    </div>
  );
}
