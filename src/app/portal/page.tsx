import { requireCashflowSession } from '@/lib/cashflow/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  PortalWorkspaceClient,
  type PortalToolItem,
} from './PortalWorkspaceClient';

export const dynamic = 'force-dynamic';

function plural(n: number, singular: string, pluralWord?: string): string {
  return `${n} ${n === 1 ? singular : (pluralWord ?? `${singular}s`)}`;
}

export default async function InternalToolsHubPage() {
  const session = await requireCashflowSession({ nextPath: '/portal' });
  const supabase = await createSupabaseServerClient();

  let activeProjectsCount = 0;
  let totalEstimatesCount = 0;
  let estimatesReady = false;
  let totalQuotationsCount = 0;
  let quotationsReady = false;
  let activePmSitesCount = 0;
  let pmReady = false;
  let totalQtySetsCount = 0;
  let qtyReady = false;
  let openProcRequestsCount = 0;
  let procReady = false;
  let invTrackedItemsCount = 0;
  let invReady = false;
  let payWorkersCount = 0;
  let payReady = false;
  let dcrTotalCount = 0;
  let dcrReady = false;
  let asOpenCasesCount = 0;
  let asReady = false;
  let cpActiveGrantsCount = 0;
  let cpReady = false;
  let calUpcomingCount = 0;
  let calReady = false;

  if (supabase) {
    const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
    const [
      projRes,
      estRes,
      qtnRes,
      pmRes,
      qtyRes,
      prRes,
      invItemRes,
      payWorkerRes,
      dcrRes,
      asCaseRes,
      cpGrantRes,
      calRes,
    ] = await Promise.all([
      supabase.from('cf_projects').select('id, status, is_archived').eq('status', 'active'),
      supabase.from('est_estimates').select('id').eq('is_archived', false),
      supabase.from('qtn_quotations').select('id').eq('is_archived', false),
      supabase
        .from('pm_projects')
        .select('id')
        .in('operational_stage', ['active', 'for_turnover', 'planned']),
      supabase.from('qty_sets').select('id').eq('is_archived', false),
      supabase
        .from('proc_requests')
        .select('id')
        .in('status', ['draft', 'submitted', 'approved', 'partially_ordered']),
      supabase.from('inv_items').select('id').eq('is_active', true),
      supabase.from('pay_workers').select('id').eq('is_active', true),
      supabase.from('dcr_reports').select('id'),
      supabase
        .from('as_cases')
        .select('id')
        .not('status', 'in', '("closed","closed_unconfirmed")'),
      supabase.from('cp_memberships').select('id').eq('status', 'active'),
      supabase
        .from('cal_events')
        .select('id')
        .eq('is_archived', false)
        .eq('status', 'scheduled')
        .gte('end_date', todayIso),
    ]);

    if (!projRes.error && projRes.data) {
      activeProjectsCount = projRes.data.filter(
        (p) => !(p as { is_archived?: boolean }).is_archived,
      ).length;
    }
    if (!estRes.error && estRes.data) {
      estimatesReady = true;
      totalEstimatesCount = estRes.data.length;
    }
    if (!qtnRes.error && qtnRes.data) {
      quotationsReady = true;
      totalQuotationsCount = qtnRes.data.length;
    }
    if (!pmRes.error && pmRes.data) {
      pmReady = true;
      activePmSitesCount = pmRes.data.length;
    }
    if (!qtyRes.error && qtyRes.data) {
      qtyReady = true;
      totalQtySetsCount = qtyRes.data.length;
    }
    if (!prRes.error && prRes.data) {
      procReady = true;
      openProcRequestsCount = prRes.data.length;
    }
    if (!invItemRes.error && invItemRes.data) {
      invReady = true;
      invTrackedItemsCount = invItemRes.data.length;
    }
    if (!payWorkerRes.error && payWorkerRes.data) {
      payReady = true;
      payWorkersCount = payWorkerRes.data.length;
    }
    if (!dcrRes.error && dcrRes.data) {
      dcrReady = true;
      dcrTotalCount = dcrRes.data.length;
    }
    if (!asCaseRes.error && asCaseRes.data) {
      asReady = true;
      asOpenCasesCount = asCaseRes.data.length;
    }
    if (!cpGrantRes.error && cpGrantRes.data) {
      cpReady = true;
      cpActiveGrantsCount = cpGrantRes.data.length;
    }
    if (!calRes.error && calRes.data) {
      calReady = true;
      calUpcomingCount = calRes.data.length;
    }
  }

  const isAdmin = session.profile.role === 'admin';

  const tools: PortalToolItem[] = [
    // ==================== GROUP 0: ALL ACTIVE TOOLS (11) ====================
    {
      id: 'cash',
      name: 'Cash Flow Monitoring',
      shortName: 'Cash Flow',
      desc: 'Track accounts, receipts and forecasts',
      stat: plural(activeProjectsCount, 'active project'),
      href: '/cashflow',
      group: 0,
      icon: 'cash',
      toneClass: 'tone_cash',
      art: 'finance',
      keywords: 'ledger wallets bank cashflow transactions billing pay receipts r2',
    },
    {
      id: 'estimate',
      name: 'Construction Cost Estimator',
      shortName: 'Cost Estimator',
      desc: 'Estimate build costs by area or budget',
      stat: estimatesReady ? plural(totalEstimatesCount, 'saved estimate') : 'Setup needed',
      href: '/estimates',
      group: 0,
      icon: 'estimate',
      toneClass: 'tone_estimate',
      art: 'estimate',
      keywords: 'pricing sqm finishes bare standard elegant rates budget',
    },
    {
      id: 'quote',
      name: 'Quotation Generator',
      shortName: 'Quotations',
      desc: 'Prepare and review client proposals',
      stat: quotationsReady ? plural(totalQuotationsCount, 'quotation') : 'Setup needed',
      href: '/quotations',
      group: 0,
      icon: 'quote',
      toneClass: 'tone_quote',
      art: 'estimate',
      keywords: 'quote proposals clients pdf milestones contract',
    },
    {
      id: 'projects',
      name: 'Project Management',
      shortName: 'Projects',
      desc: 'Manage schedules, site diaries and milestones',
      stat: pmReady ? plural(activePmSitesCount, 'active site') : 'Setup needed',
      href: '/pm',
      group: 0,
      icon: 'projects',
      toneClass: 'tone_projects',
      art: 'build',
      keywords: 'reports gantt progress construction punch list turnover',
    },
    {
      id: 'boq',
      name: 'BOQ & BOM Generator',
      shortName: 'BOQ & BOM',
      desc: 'Calculate quantities and materials',
      stat: qtyReady ? plural(totalQtySetsCount, 'package') : 'Setup needed',
      href: '/quantities',
      group: 0,
      icon: 'boq',
      toneClass: 'tone_boq',
      art: 'estimate',
      keywords: 'takeoff bill quantities materials bom boq',
    },
    {
      id: 'proc',
      name: 'Procurement Management',
      shortName: 'Procurement',
      desc: 'Manage purchase orders and deliveries',
      stat: procReady ? plural(openProcRequestsCount, 'open request') : 'Setup needed',
      href: '/procurement',
      group: 0,
      icon: 'proc',
      toneClass: 'tone_proc',
      art: 'build',
      keywords: 'supplier buying purchase order po rfq receiving invoice',
    },
    {
      id: 'inventory',
      name: 'Inventory Management',
      shortName: 'Inventory',
      desc: 'Check stock, tools and site transfers',
      stat: invReady ? plural(invTrackedItemsCount, 'material') : 'Setup needed',
      href: '/inventory',
      group: 0,
      icon: 'inventory',
      toneClass: 'tone_inventory',
      art: 'build',
      keywords: 'store warehouse stock transfer tools count custody',
    },
    {
      id: 'payroll',
      name: 'Payroll & Attendance',
      shortName: 'Payroll',
      desc: 'Track crew attendance, wages and pay runs',
      stat: payReady ? plural(payWorkersCount, 'active worker') : 'Setup needed',
      href: '/payroll',
      group: 0,
      icon: 'payroll',
      toneClass: 'tone_payroll',
      art: 'finance',
      keywords: 'crew time attendance overtime payslips wages settlement',
    },
    {
      id: 'daily',
      name: 'Daily Construction Reports',
      shortName: 'Daily Reports',
      desc: 'Log site shifts, work claims and client updates',
      stat: dcrReady ? plural(dcrTotalCount, 'report') : 'Setup needed',
      href: '/daily-reports',
      group: 0,
      icon: 'daily',
      toneClass: 'tone_daily',
      art: 'build',
      keywords: 'site diary dcr shift weather photos engineer review progress',
    },
    {
      id: 'aftersales',
      name: 'Warranty & After-Sales',
      shortName: 'After-Sales',
      desc: 'Manage turnover packs, warranties and service visits',
      stat: asReady ? plural(asOpenCasesCount, 'open case') : 'Setup needed',
      href: '/after-sales',
      group: 0,
      icon: 'aftersales',
      toneClass: 'tone_aftersales',
      art: 'build',
      keywords: 'warranty defect service visit work order handover turnover technician',
    },
    {
      id: 'clientportal',
      name: 'Client Portal',
      shortName: 'Client Portal',
      desc: 'Preview homeowner updates, decisions and requests',
      stat: cpReady ? plural(cpActiveGrantsCount, 'active grant') : 'Setup needed',
      href: '/client',
      group: 0,
      icon: 'clientportal',
      toneClass: 'tone_clientportal',
      art: 'estimate',
      keywords: 'homeowner client decisions billing proof updates documents',
    },
    {
      id: 'calendar',
      name: 'Company Calendar',
      shortName: 'Calendar',
      desc: 'Record meetings, site oculars, trainings and deadlines',
      stat: calReady ? plural(calUpcomingCount, 'upcoming event') : 'Setup needed',
      href: '/calendar',
      group: 0,
      icon: 'calendar',
      toneClass: 'tone_calendar',
      art: 'build',
      keywords: 'schedule calendar meeting ocular training inspection deadline handover site visit ics',
    },

    // ==================== GROUP 1: ACCOUNT & GOVERNANCE ====================
    {
      id: 'shield',
      name: 'Security & 2FA',
      shortName: 'Security',
      desc: 'Manage password and two-factor authentication',
      stat: session.mfaEnrolled ? '2FA Enabled' : 'Account',
      href: '/cashflow/security',
      group: 1,
      icon: 'shield',
      toneClass: '',
      art: 'finance',
      keywords: 'authenticator login password mfa totp',
    },
    {
      id: 'payslips',
      name: 'My Payslips & Time',
      shortName: 'My Payslips',
      desc: 'View your attendance logs and private payslips',
      stat: 'Account',
      href: '/me/payslips',
      group: 1,
      icon: 'payroll',
      toneClass: 'tone_payroll',
      art: 'finance',
      keywords: 'employee self service time logs pay statement',
    },
    ...(isAdmin
      ? ([
          {
            id: 'estRates',
            name: 'Estimator Rate Library',
            shortName: 'Estimator Rates',
            desc: 'Set rates by municipality and finish',
            stat: 'Admin',
            href: '/estimates/settings/rates',
            group: 1,
            icon: 'estimate',
            toneClass: 'tone_estimate',
            art: 'estimate',
            keywords: 'price rates finish specifications municipality',
          },
          {
            id: 'templates',
            name: 'Quotation Templates & Rules',
            shortName: 'Templates',
            desc: 'Manage templates and payment defaults',
            stat: 'Admin',
            href: '/quotations/settings',
            group: 1,
            icon: 'quote',
            toneClass: 'tone_quote',
            art: 'estimate',
            keywords: 'tax payment rules milestones quotation',
          },
          {
            id: 'boqRates',
            name: 'BOQ & BOM Rate Library',
            shortName: 'BOQ Rates',
            desc: 'Maintain specifications and trade rates',
            stat: 'Admin',
            href: '/quantities/library',
            group: 1,
            icon: 'boq',
            toneClass: 'tone_boq',
            art: 'estimate',
            keywords: 'waste supplier rates pack sizes trade templates',
          },
          {
            id: 'places',
            name: 'Inventory Locations & Catalog',
            shortName: 'Locations',
            desc: 'Set stores, units and stock thresholds',
            stat: 'Admin',
            href: '/inventory/settings',
            group: 1,
            icon: 'inventory',
            toneClass: 'tone_inventory',
            art: 'build',
            keywords: 'warehouse stores catalog stock units',
          },
          {
            id: 'paySettings',
            name: 'Payroll Roster, Rates & Rules',
            shortName: 'Payroll Settings',
            desc: 'Manage workers, dated rates and pay rules',
            stat: 'Admin',
            href: '/payroll/settings',
            group: 1,
            icon: 'payroll',
            toneClass: 'tone_payroll',
            art: 'finance',
            keywords: 'roster workers daily rate overtime advances',
          },
          {
            id: 'clientAccess',
            name: 'Client Access, Releases & Proofs',
            shortName: 'Client Access',
            desc: 'Manage unit grants, releases and payment proofs',
            stat: 'Admin',
            href: '/admin/client-access',
            group: 1,
            icon: 'clientportal',
            toneClass: 'tone_clientportal',
            art: 'estimate',
            keywords: 'invitations revoke client releases finance payment proof',
          },
          {
            id: 'team',
            name: 'Team Access & Audit Trail',
            shortName: 'Team Access',
            desc: 'Manage roles and review account activity',
            stat: 'Admin',
            href: '/cashflow/admin',
            group: 1,
            icon: 'team',
            toneClass: '',
            art: 'build',
            keywords: 'viewer encoder access admin users audit log',
          },
        ] satisfies PortalToolItem[])
      : []),

    // ==================== GROUP 2: PLANNED ====================
    {
      id: 'site',
      name: 'Ocular Site Visits',
      shortName: 'Ocular Visits',
      desc: 'Schedule site assessments and verification',
      stat: 'Phase 2',
      href: null,
      group: 2,
      icon: 'site',
      toneClass: '',
      art: null,
      keywords: 'ocular terrain visit assessment',
    },
    {
      id: 'pdf',
      name: 'Calibrated PDF Takeoff',
      shortName: 'PDF Takeoff',
      desc: 'Measure plans using reference scales',
      stat: 'Phase 5',
      href: null,
      group: 2,
      icon: 'folder',
      toneClass: '',
      art: null,
      keywords: 'measurement plan scale calibration takeoff',
    },
  ];

  return (
    <PortalWorkspaceClient
      fullName={session.profile.full_name}
      role={session.profile.role}
      mfaEnrolled={session.mfaEnrolled}
      tools={tools}
    />
  );
}
