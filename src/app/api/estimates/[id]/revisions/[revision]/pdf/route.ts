import { NextResponse, type NextRequest } from 'next/server';
import { company } from '@/content/site';
import { formatPhp } from '@/domain/cashflow';
import {
  buildClientSafePayload,
  canAccessEstimate,
  type EstimateRevisionRow,
  type EstimateRow,
  type EstimateScenarioLineRow,
  type EstimateScenarioRow,
  type RateVersionRow,
} from '@/domain/estimates';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

function esc(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string; revision: string }> },
) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { id, revision } = await context.params;
  const revNo = Number(revision.replace(/^R/i, ''));
  if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(revNo) || revNo < 1) {
    return NextResponse.json({ error: 'Invalid estimate or revision reference' }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
  }

  const { data: est } = await supabase
    .from('est_estimates')
    .select('*')
    .eq('id', id)
    .maybeSingle<EstimateRow>();

  // E15: Deny unauthorized access to restricted leads
  if (!est || !canAccessEstimate(session.profile.role, session.userId, est)) {
    return NextResponse.json({ error: 'Estimate not found or access denied' }, { status: 404 });
  }

  const { data: rev } = await supabase
    .from('est_revisions')
    .select('*')
    .eq('estimate_id', id)
    .eq('revision_no', revNo)
    .maybeSingle<EstimateRevisionRow>();

  if (!rev) {
    return NextResponse.json({ error: 'Revision not found' }, { status: 404 });
  }

  const { data: scenarios } = await supabase
    .from('est_scenarios')
    .select('*')
    .eq('revision_id', rev.id)
    .order('sort_order', { ascending: true });

  const scenList = (scenarios ?? []) as EstimateScenarioRow[];
  const selected =
    scenList.find((s) => s.id === rev.selected_scenario_id) ?? scenList[0];

  if (!selected) {
    return NextResponse.json({ error: 'Scenario not found' }, { status: 404 });
  }

  const [linesRes, ratesRes] = await Promise.all([
    supabase
      .from('est_scenario_lines')
      .select('*')
      .eq('scenario_id', selected.id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('est_rate_versions')
      .select('id, spec_rows')
      .eq('package_name', selected.package_name)
      .limit(1),
  ]);

  const lines = (linesRes.data ?? []) as EstimateScenarioLineRow[];
  const rateSpec = ((ratesRes.data?.[0] as Partial<RateVersionRow> | undefined)?.spec_rows ?? []);

  // Strictly strips internal notes, margins, and review comments (E14)
  const doc = buildClientSafePayload({
    estimate: est,
    revision: rev,
    scenario: selected,
    lines,
    specRows: rateSpec,
  });

  // Record export event WITHOUT marking estimate as delivered/sent (E14)
  await supabase.from('est_events').insert({
    estimate_id: est.id,
    revision_id: rev.id,
    action: 'pdf_export',
    actor_id: session.userId,
    metadata: { revision_no: rev.revision_no },
  });

  const titleBanner = doc.isPartial
    ? 'PARTIAL PRELIMINARY ESTIMATE (PENDING ITEMS LISTED BELOW)'
    : 'PRELIMINARY CONSTRUCTION ESTIMATE';

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="robots" content="noindex, nofollow" />
<title>${esc(doc.estimateNo)} ${esc(doc.revisionLabel)} — ${esc(company.name)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; color: #111210; background: #f3f2ec; line-height: 1.45; }
  .toolbar { background: #111210; color: #fff; padding: 12px 24px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .toolbar button { background: #dfbd77; color: #111210; border: 0; padding: 9px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; }
  .sheet { max-width: 210mm; margin: 20px auto; background: #fff; padding: 18mm 16mm; box-shadow: 0 10px 30px rgba(0,0,0,0.08); }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #dfbd77; padding-bottom: 14px; margin-bottom: 18px; }
  .brand { font-size: 15pt; font-weight: 800; letter-spacing: 0.06em; }
  .brand small { display: block; font-size: 8.5pt; color: #5b5a52; font-weight: 500; letter-spacing: 0.02em; margin-top: 2px; }
  .meta { text-align: right; font-size: 9pt; color: #444; }
  .badge { display: inline-block; padding: 4px 10px; border-radius: 4px; font-size: 8.5pt; font-weight: 700; letter-spacing: 0.05em; background: ${doc.isPartial ? '#fef3d6' : '#111210'}; color: ${doc.isPartial ? '#7a4f01' : '#dfbd77'}; margin-bottom: 12px; }
  .sampleWarn { background: #fdecec; border: 1px solid #f0a8a2; color: #912018; padding: 10px 12px; border-radius: 6px; font-size: 9pt; font-weight: 700; margin-bottom: 14px; }
  .summaryGrid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 18px; }
  .box { border: 1px solid #d6d4cb; border-radius: 6px; padding: 10px 12px; }
  .boxDark { background: #111210; color: #fff; border-color: #111210; }
  .lbl { font-size: 7.5pt; text-transform: uppercase; letter-spacing: 0.06em; color: #666; }
  .boxDark .lbl { color: #dfbd77; }
  .val { font-size: 13pt; font-weight: 700; margin-top: 3px; font-variant-numeric: tabular-nums; }
  h2 { font-size: 10.5pt; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid #d6d4cb; padding-bottom: 5px; margin: 18px 0 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 9pt; }
  th, td { text-align: left; padding: 7px 8px; border-bottom: 1px solid #eceae2; vertical-align: top; }
  th { font-size: 8pt; text-transform: uppercase; color: #5b5a52; background: #f9f8f4; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .notice { margin-top: 18px; padding: 12px 14px; background: #f9f8f4; border-left: 3px solid #dfbd77; font-size: 8.5pt; color: #333; }
  .pageBreak { page-break-before: always; margin-top: 24px; }
  @media print {
    body { background: #fff; }
    .toolbar { display: none !important; }
    .sheet { margin: 0; box-shadow: none; padding: 0; max-width: none; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <span>Client-Safe Preliminary Estimate · ${esc(doc.estimateNo)} ${esc(doc.revisionLabel)} (Internal notes excluded)</span>
    <button onclick="window.print()">Print / Save as PDF</button>
  </div>
  <main class="sheet">
    <div class="head">
      <div class="brand">
        ${esc(company.name)}
        <small>Dasmariñas, Cavite · Philippines</small>
      </div>
      <div class="meta">
        <div><strong>${esc(doc.estimateNo)} · ${esc(doc.revisionLabel)}</strong></div>
        <div>Date: ${esc(doc.dateIso)}${doc.validUntil ? ` · Valid until: ${esc(doc.validUntil)}` : ''}</div>
        <div>Status: ${esc(rev.status.replace('_', ' ').toUpperCase())}</div>
      </div>
    </div>

    <div class="badge">${esc(titleBanner)}</div>
    ${doc.usesSampleRates ? '<div class="sampleWarn">SAMPLE PREVIEW ONLY — Uses inactive reference rates. Not approved for client issue.</div>' : ''}

    <div class="summaryGrid">
      <div class="box">
        <div class="lbl">Client &amp; Location</div>
        <div style="font-weight:700; margin-top:3px;">${esc(doc.clientName)}</div>
        <div style="font-size:8.5pt; color:#555;">${esc(doc.projectName)} · ${esc(doc.location)}</div>
      </div>
      <div class="box">
        <div class="lbl">Selected Finish &amp; Area</div>
        <div class="val">${esc(doc.totalAreaLabel)}</div>
        <div style="font-size:8.5pt; color:#555;">${esc(doc.packageLabel)}</div>
      </div>
      <div class="box boxDark">
        <div class="lbl">${doc.isPartial ? 'Partial Estimate Total' : 'Preliminary Estimate'}</div>
        <div class="val">${esc(formatPhp(doc.preliminaryTotalCents))}</div>
        <div style="font-size:8pt; color:#d8d6cc;">Building: ${esc(formatPhp(doc.buildingSubtotalCents))}</div>
      </div>
    </div>

    <h2>Floor Area &amp; Building Breakdown</h2>
    <table>
      <thead><tr><th>Level</th><th>Space / Scope</th><th class="num">Area / Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead>
      <tbody>
        ${doc.areaLines
          .map(
            (l) =>
              `<tr><td>${esc(l.level)}</td><td>${esc(l.description)}</td><td class="num">${esc(l.qtyLabel)}</td><td class="num">${esc(l.rateLabel)}</td><td class="num"><strong>${esc(formatPhp(l.amountCents))}</strong></td></tr>`,
          )
          .join('')}
      </tbody>
    </table>

    ${
      doc.extrasAndAllowances.length > 0
        ? `<h2>Additional Work &amp; Provisional Allowances</h2>
    <table>
      <thead><tr><th>Item</th><th>Classification</th><th class="num">Qty</th><th class="num">Amount</th></tr></thead>
      <tbody>
        ${doc.extrasAndAllowances
          .map(
            (e) =>
              `<tr><td>${esc(e.description)}</td><td>${esc(e.stateLabel)}</td><td class="num">${esc(e.qtyLabel)}</td><td class="num"><strong>${esc(formatPhp(e.amountCents))}</strong></td></tr>`,
          )
          .join('')}
      </tbody>
    </table>`
        : ''
    }

    ${
      doc.pendingItems.length > 0
        ? `<h2>Items Requiring Pricing / Site Verification</h2>
    <table>
      <thead><tr><th>Scope Item</th><th>Status &amp; Next Step</th></tr></thead>
      <tbody>
        ${doc.pendingItems
          .map((p) => `<tr><td><strong>${esc(p.description)}</strong></td><td>${esc(p.note)}</td></tr>`)
          .join('')}
      </tbody>
    </table>`
        : ''
    }

    ${
      doc.exclusions.length > 0
        ? `<h2>Exclusions</h2>
    <table>
      <thead><tr><th>Excluded Item</th><th>Responsibility</th></tr></thead>
      <tbody>
        ${doc.exclusions
          .map((x) => `<tr><td>${esc(x.description)}</td><td>${esc(x.suppliedBy)}</td></tr>`)
          .join('')}
      </tbody>
    </table>`
        : ''
    }

    <div class="notice">
      <div style="margin-bottom:6px;"><strong>Scope Qualification:</strong> ${esc(doc.qualificationNotice)}</div>
      <div><strong>Tax &amp; Pricing Basis:</strong> ${esc(doc.taxWording)}</div>
    </div>

    ${
      doc.specRows.length > 0
        ? `<div class="pageBreak">
      <div style="display:flex; justify-content:space-between; font-size:8.5pt; color:#555; margin-bottom:8px;">
        <span>${esc(company.name)} — ${esc(doc.packageLabel)} Specifications</span>
        <span>${esc(doc.estimateNo)} ${esc(doc.revisionLabel)} · Page 2</span>
      </div>
      <h2>Finish Specification Reference (${esc(doc.packageLabel)})</h2>
      <table>
        <thead><tr><th style="width:28%;">Trade</th><th>Included Specification</th></tr></thead>
        <tbody>
          ${doc.specRows
            .map((r) => `<tr><td><strong>${esc(r.trade)}</strong></td><td>${esc(r.spec)}</td></tr>`)
            .join('')}
        </tbody>
      </table>
    </div>`
        : ''
    }
  </main>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
