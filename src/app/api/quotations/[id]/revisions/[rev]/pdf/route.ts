import { NextResponse, type NextRequest } from 'next/server';
import { formatPhp } from '@/domain/cashflow';
import {
  buildClientQuotationDoc,
  canAccessQuotation,
  type QuotationLineRow,
  type QuotationMilestoneRow,
  type QuotationRevisionRow,
  type QuotationRow,
} from '@/domain/quotations';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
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
  request: NextRequest,
  context: { params: Promise<{ id: string; rev: string }> },
) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { id, rev } = await context.params;
  const revNo = Number(rev.replace(/^R/i, ''));
  const formatMode = request.nextUrl.searchParams.get('format') === 'summary' ? 'summary' : 'detailed';

  if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(revNo) || revNo < 1) {
    return NextResponse.json({ error: 'Invalid quotation or revision reference' }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const { data: qtn } = await supabase
    .from('qtn_quotations')
    .select('*')
    .eq('id', id)
    .maybeSingle<QuotationRow>();

  // Q14: Enforce restricted access
  if (!qtn || !canAccessQuotation(session.profile.role, session.userId, qtn)) {
    return NextResponse.json({ error: 'Quotation not found or access denied' }, { status: 404 });
  }

  const { data: revRow } = await supabase
    .from('qtn_revisions')
    .select('*')
    .eq('quotation_id', id)
    .eq('revision_no', revNo)
    .maybeSingle<QuotationRevisionRow>();

  if (!revRow) {
    return NextResponse.json({ error: 'Revision not found' }, { status: 404 });
  }

  const [linesRes, msRes] = await Promise.all([
    supabase
      .from('qtn_lines')
      .select('*')
      .eq('revision_id', revRow.id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('qtn_milestones')
      .select('*')
      .eq('revision_id', revRow.id)
      .order('sort_order', { ascending: true }),
  ]);

  // Q14: Dedicated client-safe allowlist (zero internal_notes, client_budget, margins, or review notes!)
  const doc = buildClientQuotationDoc({
    quotation: qtn,
    revision: revRow,
    lines: (linesRes.data ?? []) as QuotationLineRow[],
    milestones: (msRes.data ?? []) as QuotationMilestoneRow[],
    todayIso: getManilaTodayIso(),
  });

  // Q12: Audit PDF export WITHOUT marking delivered/issued
  await supabase.from('qtn_events').insert({
    quotation_id: qtn.id,
    revision_id: revRow.id,
    action: 'pdf_export',
    actor_id: session.userId,
    metadata: { revision_no: revRow.revision_no, format: formatMode },
  });

  const totalPages = formatMode === 'summary' ? '01' : '03';
  const footerLabel = `${doc.projectName.toUpperCase()} / ${doc.isDraftForReview ? 'ILLUSTRATIVE PROPOSAL' : 'CONSTRUCTION PROPOSAL'}`;

  const renderTopBanner = () => `
    <header class="ps-band">
      <div class="ps-band-left">
        <div class="ps-brand">PRIME STALLION</div>
        <div class="ps-brand-sub">CONSTRUCTION &amp; DEVELOPMENT INC.</div>
      </div>
      <div class="ps-band-right">
        <div class="ps-status-gold">${esc(doc.statusBannerTitle)}</div>
        <div class="ps-status-sub">${esc(doc.statusBannerSub)}</div>
      </div>
    </header>
  `;

  const renderMetaBar = (sectionTag: string) => `
    <div class="ps-meta-bar">
      <span class="ps-sec-tag">${esc(sectionTag)}</span>
      <span class="ps-ref-tag">${esc(doc.quotationNo)} &bull; ${esc(doc.revisionLabel)} / ${esc(doc.dateFormatted)}</span>
    </div>
  `;

  const renderFooter = (pageNum: string) => `
    <footer class="ps-footer">
      <span>${esc(footerLabel)}</span>
      <span>${pageNum} / ${totalPages}</span>
    </footer>
  `;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="robots" content="noindex, nofollow" />
<title>${esc(doc.quotationNo)} ${esc(doc.revisionLabel)} — ${esc(doc.projectName)}</title>
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; color: #111210; background: #eceae2; line-height: 1.48; }
  .toolbar { background: #111210; color: #fff; padding: 12px 24px; display: flex; justify-content: space-between; align-items: center; gap: 12px; position: sticky; top: 0; z-index: 20; }
  .toolbar a, .toolbar button { background: #dfbd77; color: #111210; border: 0; padding: 8px 14px; border-radius: 6px; font-weight: 700; font-size: 13px; cursor: pointer; text-decoration: none; }
  .toolbar .btn-ghost { background: transparent; color: #f7f6f2; border: 1px solid rgba(255,255,255,0.28); }
  .page { width: 210mm; min-height: 297mm; margin: 20px auto; background: #ffffff; box-shadow: 0 12px 34px rgba(17,18,16,0.12); display: flex; flex-direction: column; position: relative; }
  .ps-band { background: #111210; color: #fff; padding: 14mm 16mm 10mm; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
  .ps-brand { color: #dfbd77; font-size: 15pt; font-weight: 800; letter-spacing: 0.08em; line-height: 1.1; }
  .ps-brand-sub { color: #ffffff; font-size: 7.5pt; font-weight: 700; letter-spacing: 0.08em; margin-top: 3px; }
  .ps-band-right { text-align: right; }
  .ps-status-gold { color: #dfbd77; font-size: 8.5pt; font-weight: 700; letter-spacing: 0.08em; }
  .ps-status-sub { color: #e6e4dc; font-size: 7.5pt; font-weight: 600; letter-spacing: 0.06em; margin-top: 3px; }
  .page-body { padding: 11mm 16mm 10mm; flex: 1; display: flex; flex-direction: column; }
  .ps-meta-bar { display: flex; justify-content: space-between; align-items: center; font-size: 8pt; font-weight: 700; letter-spacing: 0.08em; margin-bottom: 5mm; }
  .ps-sec-tag { color: #8a6a2a; }
  .ps-ref-tag { color: #5b5a52; }
  h1 { font-size: 25pt; letter-spacing: -0.03em; margin: 0 0 2mm; line-height: 1.1; }
  .subtitle { color: #5b5a52; font-size: 10pt; margin: 0 0 7mm; }
  .hero-box { background: #111210; color: #ffffff; padding: 8mm 9mm; margin-bottom: 8mm; }
  .hero-kicker { color: #dfbd77; font-size: 8pt; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
  .hero-price { font-size: 30pt; font-weight: 800; letter-spacing: -0.02em; margin: 2mm 0 2mm; font-variant-numeric: tabular-nums; }
  .hero-note { color: #d6d4cb; font-size: 9pt; }
  h2 { font-size: 12pt; font-weight: 700; margin: 6mm 0 3mm; letter-spacing: -0.01em; }
  table { width: 100%; border-collapse: collapse; font-size: 9.2pt; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  .simple-table td { padding: 3.2mm 1mm; border-bottom: 1px solid #e4e2da; }
  .simple-table .total-row td { background: #f6f3e8; font-weight: 700; padding: 3.6mm 3mm; border-bottom: 1px solid #d9d3be; }
  .dark-table th { background: #111210; color: #ffffff; padding: 3mm 3.5mm; font-size: 7.5pt; letter-spacing: 0.08em; text-transform: uppercase; text-align: left; }
  .dark-table td { padding: 3.4mm 3.5mm; border-bottom: 1px solid #e4e2da; }
  .dark-table .total-row td { background: #f6f3e8; font-weight: 700; border-bottom: 1px solid #d9d3be; }
  .num { text-align: right !important; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .callout { background: #f7f4ea; border-left: 3px solid #c59b43; padding: 4.5mm 5.5mm; margin-top: 6mm; font-size: 8.8pt; color: #3d3b34; }
  .callout strong { display: block; color: #7a5814; margin-bottom: 1.5mm; font-size: 9pt; }
  .prose { font-size: 9.2pt; color: #3d3b34; margin: 0 0 3.5mm; white-space: pre-line; }
  .decisions { list-style: none; padding: 0; margin: 3mm 0 0; display: grid; gap: 4.5mm; }
  .decisions li { display: grid; grid-template-columns: 9mm 1fr; gap: 3mm; font-size: 9.2pt; color: #3d3b34; }
  .dec-num { color: #8a6a2a; font-weight: 800; font-size: 9.5pt; }
  .sign-note { margin-top: auto; padding-top: 6mm; border-top: 1px solid #e4e2da; font-size: 8.5pt; font-weight: 700; color: ${doc.isDraftForReview ? '#912018' : '#146c43'}; }
  .ps-footer { padding: 4mm 16mm 7mm; border-top: 1px solid #e4e2da; display: flex; justify-content: space-between; font-size: 7.5pt; font-weight: 700; letter-spacing: 0.06em; color: #5b5a52; }
  .page-break { page-break-before: always; break-before: page; }
  @media print {
    body { background: #fff; }
    .toolbar { display: none !important; }
    .page { margin: 0; box-shadow: none; width: auto; min-height: 297mm; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <span>Client-Safe Proposal · ${esc(doc.quotationNo)} ${esc(doc.revisionLabel)} (${formatMode === 'summary' ? '1-Page Summary' : '3-Page Detailed'})</span>
    <div style="display:flex; gap:8px;">
      <a class="btn-ghost" href="?format=${formatMode === 'summary' ? 'detailed' : 'summary'}">
        Switch to ${formatMode === 'summary' ? '3-Page Detailed' : '1-Page Summary'}
      </a>
      <button onclick="window.print()">Print / Save as PDF</button>
    </div>
  </div>

  <!-- PAGE 1: CONSTRUCTION PROPOSAL -->
  <section class="page">
    ${renderTopBanner()}
    <div class="page-body">
      ${renderMetaBar('01 / CONSTRUCTION PROPOSAL')}
      <h1>${esc(doc.projectName)}</h1>
      <p class="subtitle">${esc(doc.location)} &nbsp;/&nbsp; ${esc(doc.finishLabel)}</p>

      <div class="hero-box">
        <div class="hero-kicker">SELECTED SCOPE &nbsp;/&nbsp; ${esc(doc.scopeHeadline.toUpperCase())}</div>
        <div class="hero-price">${esc(formatPhp(doc.selectedTotalCents, { wholeOnly: true }))}</div>
        <div class="hero-note">
          ${
            doc.provisionalIncludedCents > 0
              ? `Includes ${esc(formatPhp(doc.provisionalIncludedCents, { wholeOnly: true }))} in provisional allowances.`
              : esc(doc.taxWording || 'Based on confirmed scope and measurements.')
          }
        </div>
      </div>

      <h2>How the price is built up</h2>
      <table class="simple-table">
        <tbody>
          ${doc.summaryGroups
            .map(
              (g) =>
                `<tr><td>${esc(g.label)}</td><td class="num"><strong>${esc(formatPhp(g.amountCents, { wholeOnly: true }))}</strong></td></tr>`,
            )
            .join('')}
          ${
            doc.taxCents > 0
              ? `<tr><td>VAT (12%, added separately)</td><td class="num"><strong>${esc(formatPhp(doc.taxCents, { wholeOnly: true }))}</strong></td></tr>`
              : ''
          }
          <tr class="total-row">
            <td>Selected total</td>
            <td class="num">${esc(formatPhp(doc.selectedTotalCents, { wholeOnly: true }))}</td>
          </tr>
        </tbody>
      </table>

      ${doc.optionalComparisons
        .map(
          (opt) => `
        <h2>${esc(opt.title)}</h2>
        <p class="prose">${esc(opt.detailText)} This optional addition is excluded from the selected total.</p>
        <table class="simple-table">
          <tbody>
            <tr><td>${esc(opt.description)}</td><td class="num"><strong>${esc(formatPhp(opt.amountCents, { wholeOnly: true }))}</strong></td></tr>
            <tr class="total-row"><td>Alternative total with ${esc(opt.description.toLowerCase())}</td><td class="num">${esc(formatPhp(opt.alternativeTotalCents, { wholeOnly: true }))}</td></tr>
          </tbody>
        </table>
      `,
        )
        .join('')}

      <div class="callout">
        <strong>Before choosing an option</strong>
        Review the measurements and exclusions${formatMode === 'detailed' ? ' on page 2. The payment schedule on page 3 uses the selected total' : ' below'}.${doc.isDraftForReview ? ' Prices and terms are for review only.' : ''}
      </div>
    </div>
    ${renderFooter('01')}
  </section>

  ${
    formatMode === 'detailed'
      ? `
  <!-- PAGE 2: MEASUREMENT BASIS & SCOPE -->
  <section class="page page-break">
    ${renderTopBanner()}
    <div class="page-body">
      ${renderMetaBar('02 / MEASUREMENT BASIS')}
      <h1>Scope and pricing</h1>
      <p class="subtitle">${esc(doc.scopeHeadline)} &nbsp;/&nbsp; Base selection</p>

      <table class="dark-table">
        <thead>
          <tr>
            <th>Work Item</th>
            <th class="num">Quantity</th>
            <th class="num">Rate</th>
            <th class="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${doc.workItems
            .map(
              (item) => `
            <tr>
              <td>${esc(item.description)}${item.isProvisional ? ' <span style="color:#7a5814;font-size:8pt;">(Provisional)</span>' : ''}</td>
              <td class="num">${esc(item.qtyLabel)}</td>
              <td class="num">${esc(item.rateLabel)}</td>
              <td class="num"><strong>${esc(formatPhp(item.amountCents, { wholeOnly: true }))}</strong></td>
            </tr>`,
            )
            .join('')}
          <tr class="total-row">
            <td colspan="3">Selected total</td>
            <td class="num">${esc(formatPhp(doc.selectedTotalCents, { wholeOnly: true }))}</td>
          </tr>
        </tbody>
      </table>

      ${
        doc.measurementNotes
          ? `<h2>Measurements behind the price</h2><p class="prose">${esc(doc.measurementNotes)}</p>`
          : ''
      }

      ${
        doc.exclusionsText
          ? `<h2>Separate costs</h2><p class="prose">${esc(doc.exclusionsText)}</p>`
          : ''
      }

      ${
        doc.itemsToConfirm
          ? `<div class="callout"><strong>Items to confirm</strong>${esc(doc.itemsToConfirm)}</div>`
          : ''
      }
    </div>
    ${renderFooter('02')}
  </section>

  <!-- PAGE 3: PAYMENT MILESTONES & DECISIONS -->
  <section class="page page-break">
    ${renderTopBanner()}
    <div class="page-body">
      ${renderMetaBar(doc.isDraftForReview ? '03 / ILLUSTRATIVE TERMS' : '03 / PAYMENT & TERMS')}
      <h1>Payment milestones</h1>
      <p class="subtitle">Selected scope &nbsp;/&nbsp; ${esc(doc.scopeHeadline)}</p>

      <div class="callout" style="margin-top:0; margin-bottom:6mm;">
        <strong>${doc.isDraftForReview ? 'Illustrative schedule only' : 'Agreed milestone schedule'}</strong>
        ${
          doc.isDraftForReview
            ? 'These allocations demonstrate how the quotation distributes the selected price. No payment is due under an unapproved draft.'
            : esc(doc.durationText || 'Each payment becomes due upon written verification of its construction milestone.')
        }
      </div>

      <table class="dark-table">
        <thead>
          <tr>
            <th>${doc.isDraftForReview ? 'Example Milestone' : 'Milestone'}</th>
            <th class="num">Share</th>
            ${doc.hasRetention ? '<th class="num">Gross</th><th class="num">Withheld</th><th class="num">Due Now</th>' : '<th class="num">Amount</th>'}
          </tr>
        </thead>
        <tbody>
          ${doc.milestones
            .map(
              (m) => `
            <tr>
              <td>${esc(m.name)}</td>
              <td class="num">${esc(m.shareLabel)}</td>
              ${
                doc.hasRetention
                  ? `<td class="num">${esc(formatPhp(m.grossCents, { wholeOnly: true }))}</td>
                     <td class="num">${esc(formatPhp(m.retentionWithheldCents, { wholeOnly: true }))}</td>
                     <td class="num"><strong>${esc(formatPhp(m.netDueCents, { wholeOnly: true }))}</strong></td>`
                  : `<td class="num"><strong>${esc(formatPhp(m.grossCents, { wholeOnly: true }))}</strong></td>`
              }
            </tr>`,
            )
            .join('')}
          <tr class="total-row">
            <td colspan="2">Total allocation &middot; 100%</td>
            ${
              doc.hasRetention
                ? `<td class="num">${esc(formatPhp(doc.selectedTotalCents, { wholeOnly: true }))}</td>
                   <td class="num">${esc(formatPhp(doc.totalRetentionWithheldCents, { wholeOnly: true }))}</td>
                   <td class="num">${esc(formatPhp(doc.selectedTotalCents - doc.totalRetentionWithheldCents, { wholeOnly: true }))}</td>`
                : `<td class="num">${esc(formatPhp(doc.selectedTotalCents, { wholeOnly: true }))}</td>`
            }
          </tr>
        </tbody>
      </table>

      ${
        doc.decisionsList.length > 0
          ? `<h2>Decisions for the next discussion</h2>
      <ol class="decisions">
        ${doc.decisionsList
          .map(
            (item, idx) =>
              `<li><span class="dec-num">${String(idx + 1).padStart(2, '0')}</span><span>${esc(item)}</span></li>`,
          )
          .join('')}
      </ol>`
          : ''
      }

      <div class="sign-note">
        ${
          doc.isDraftForReview
            ? 'Draft copy only. This document is unavailable for signature or formal acceptance until approved and issued.'
            : `Prepared for ${esc(doc.clientName)} · Valid until ${esc(doc.validUntil ?? 'confirmation')} · ${esc(doc.taxWording)}`
        }
      </div>
    </div>
    ${renderFooter('03')}
  </section>`
      : ''
  }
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
