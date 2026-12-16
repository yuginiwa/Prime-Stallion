import 'server-only';
import type { ProjectRow } from '@/domain/cashflow';
import type {
  ProcGoodsReceiptLineRow,
  ProcGoodsReceiptRow,
  ProcInvoiceRow,
  ProcOfferRow,
  ProcOrderLineRow,
  ProcOrderRow,
  ProcRequestLineRow,
  ProcRequestRow,
  ProcRfqRow,
  ProcSupplierRow,
} from '@/domain/procurement';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type ProcurementDataset = {
  suppliers: ProcSupplierRow[];
  requests: ProcRequestRow[];
  requestLines: ProcRequestLineRow[];
  rfqs: ProcRfqRow[];
  offers: ProcOfferRow[];
  orders: ProcOrderRow[];
  orderLines: ProcOrderLineRow[];
  receipts: ProcGoodsReceiptRow[];
  receiptLines: ProcGoodsReceiptLineRow[];
  invoices: ProcInvoiceRow[];
  cfProjects: ProjectRow[];
  bomRequests: Array<{
    id: string;
    qty_set_id: string;
    request_ref: string;
    need_date: string;
    delivery_location: string;
    total_estimated_cents: number;
    status: string;
  }>;
  todayIso: string;
  schemaReady: boolean;
};

function normNum(v: unknown, fallback = 0): number {
  const n = Number(v ?? fallback);
  return Number.isFinite(n) ? n : fallback;
}

export async function getProcurementDataset(
  nextPath = '/procurement',
): Promise<ProcurementDataset> {
  await requireCashflowSession({ nextPath });
  const todayIso = getManilaTodayIso();
  const supabase = await createSupabaseServerClient();
  const empty: ProcurementDataset = {
    suppliers: [],
    requests: [],
    requestLines: [],
    rfqs: [],
    offers: [],
    orders: [],
    orderLines: [],
    receipts: [],
    receiptLines: [],
    invoices: [],
    cfProjects: [],
    bomRequests: [],
    todayIso,
    schemaReady: false,
  };
  if (!supabase) return empty;

  const [
    supRes,
    reqRes,
    reqLinesRes,
    rfqRes,
    offRes,
    ordRes,
    ordLinesRes,
    grRes,
    grLinesRes,
    invRes,
    cfRes,
    bomReqRes,
  ] = await Promise.all([
    supabase.from('proc_suppliers').select('*').order('name', { ascending: true }),
    supabase.from('proc_requests').select('*').order('created_at', { ascending: false }),
    supabase.from('proc_request_lines').select('*').order('sort_order', { ascending: true }),
    supabase.from('proc_rfqs').select('*').order('created_at', { ascending: false }),
    supabase.from('proc_offers').select('*').order('delivered_total_cents', { ascending: true }),
    supabase.from('proc_orders').select('*').order('created_at', { ascending: false }),
    supabase.from('proc_order_lines').select('*').order('sort_order', { ascending: true }),
    supabase.from('proc_goods_receipts').select('*').order('created_at', { ascending: false }),
    supabase.from('proc_goods_receipt_lines').select('*'),
    supabase.from('proc_invoices').select('*').order('created_at', { ascending: false }),
    supabase.from('cf_projects').select('*').order('name', { ascending: true }),
    supabase
      .from('qty_material_requests')
      .select('id, qty_set_id, request_ref, need_date, delivery_location, total_estimated_cents, status')
      .in('status', ['draft', 'submitted', 'approved'])
      .order('created_at', { ascending: false }),
  ]);

  const cfProjects = ((cfRes.data ?? []) as ProjectRow[]).filter(
    (p) => !p.is_archived && p.code.toUpperCase() !== 'PS-OVERHEAD',
  );

  if (reqRes.error) {
    return { ...empty, cfProjects, schemaReady: false };
  }

  return {
    suppliers: (supRes.data ?? []) as ProcSupplierRow[],
    requests: ((reqRes.data ?? []) as ProcRequestRow[]).map((r) => ({
      ...r,
      already_covered_cents: normNum(r.already_covered_cents),
      estimated_total_cents: normNum(r.estimated_total_cents),
    })),
    requestLines: ((reqLinesRes.data ?? []) as ProcRequestLineRow[]).map((l) => ({
      ...l,
      full_need_packs: normNum(l.full_need_packs),
      stock_packs: normNum(l.stock_packs),
      inbound_packs: normNum(l.inbound_packs),
      requested_packs: normNum(l.requested_packs),
      awarded_packs: normNum(l.awarded_packs),
      est_unit_price_cents: normNum(l.est_unit_price_cents),
      est_total_cents: normNum(l.est_total_cents),
    })),
    rfqs: ((rfqRes.data ?? []) as ProcRfqRow[]).map((r) => ({
      ...r,
      available_budget_cents: normNum(r.available_budget_cents),
    })),
    offers: ((offRes.data ?? []) as ProcOfferRow[]).map((o) => ({
      ...o,
      goods_subtotal_cents: normNum(o.goods_subtotal_cents),
      freight_cents: normNum(o.freight_cents),
      discount_cents: normNum(o.discount_cents),
      tax_cents: normNum(o.tax_cents),
      delivered_total_cents: normNum(o.delivered_total_cents),
      line_prices: Array.isArray(o.line_prices) ? o.line_prices : [],
    })),
    orders: ((ordRes.data ?? []) as ProcOrderRow[]).map((o) => ({
      ...o,
      freight_cents: normNum(o.freight_cents),
      total_delivered_cents: normNum(o.total_delivered_cents),
      estimate_basis_cents: normNum(o.estimate_basis_cents),
      advance_paid_cents: normNum(o.advance_paid_cents),
    })),
    orderLines: ((ordLinesRes.data ?? []) as ProcOrderLineRow[]).map((l) => ({
      ...l,
      ordered_packs: normNum(l.ordered_packs),
      cancelled_packs: normNum(l.cancelled_packs),
      accepted_packs: normNum(l.accepted_packs),
      rejected_packs: normNum(l.rejected_packs),
      inspection_packs: normNum(l.inspection_packs),
      returned_packs: normNum(l.returned_packs),
      invoiced_packs: normNum(l.invoiced_packs),
      unit_price_cents: normNum(l.unit_price_cents),
      line_total_cents: normNum(l.line_total_cents),
    })),
    receipts: ((grRes.data ?? []) as ProcGoodsReceiptRow[]).map((g) => ({
      ...g,
      accepted_value_cents: normNum(g.accepted_value_cents),
    })),
    receiptLines: ((grLinesRes.data ?? []) as ProcGoodsReceiptLineRow[]).map((l) => ({
      ...l,
      arrived_packs: normNum(l.arrived_packs),
      accepted_packs: normNum(l.accepted_packs),
      rejected_packs: normNum(l.rejected_packs),
      inspection_packs: normNum(l.inspection_packs),
      return_packs: normNum(l.return_packs),
    })),
    invoices: ((invRes.data ?? []) as ProcInvoiceRow[]).map((inv) => ({
      ...inv,
      billed_total_cents: normNum(inv.billed_total_cents),
      accepted_ceiling_cents: normNum(inv.accepted_ceiling_cents),
      unmatched_cents: normNum(inv.unmatched_cents),
      advance_applied_cents: normNum(inv.advance_applied_cents),
      net_payable_cents: normNum(inv.net_payable_cents),
      paid_cents: normNum(inv.paid_cents),
      line_matches: Array.isArray(inv.line_matches) ? inv.line_matches : [],
    })),
    cfProjects,
    bomRequests: (bomReqRes.data ?? []) as ProcurementDataset['bomRequests'],
    todayIso,
    schemaReady: true,
  };
}
