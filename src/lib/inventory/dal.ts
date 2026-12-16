import type { ProjectRow } from '@/domain/cashflow';
import type {
  InvCountRow,
  InvDemandRow,
  InvItemRow,
  InvLocationRow,
  InvMovementRow,
  InvReservationRow,
  InvStockBalanceRow,
  InvToolEventRow,
  InvToolRow,
  InvTransferRow,
} from '@/domain/inventory';
import type { ProcGoodsReceiptRow, ProcOrderLineRow, ProcOrderRow } from '@/domain/procurement';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type InventoryDataset = {
  schemaReady: boolean;
  locations: InvLocationRow[];
  items: InvItemRow[];
  balances: InvStockBalanceRow[];
  demands: InvDemandRow[];
  reservations: InvReservationRow[];
  movements: InvMovementRow[];
  transfers: InvTransferRow[];
  tools: InvToolRow[];
  toolEvents: InvToolEventRow[];
  counts: InvCountRow[];
  projects: ProjectRow[];
  procOrders: ProcOrderRow[];
  procOrderLines: ProcOrderLineRow[];
  procReceipts: ProcGoodsReceiptRow[];
};

const EMPTY_DATASET: InventoryDataset = {
  schemaReady: false,
  locations: [],
  items: [],
  balances: [],
  demands: [],
  reservations: [],
  movements: [],
  transfers: [],
  tools: [],
  toolEvents: [],
  counts: [],
  projects: [],
  procOrders: [],
  procOrderLines: [],
  procReceipts: [],
};

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function nullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function getInventoryDataset(): Promise<InventoryDataset> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return EMPTY_DATASET;

  const [
    locRes,
    itemRes,
    balRes,
    demRes,
    resvRes,
    movRes,
    trfRes,
    toolRes,
    toolEvRes,
    cntRes,
    projRes,
    poRes,
    poLineRes,
    grRes,
  ] = await Promise.all([
    supabase.from('inv_locations').select('*').order('code', { ascending: true }),
    supabase.from('inv_items').select('*').order('material_code', { ascending: true }),
    supabase.from('inv_stock_balances').select('*').order('updated_at', { ascending: false }),
    supabase.from('inv_demands').select('*').order('need_date', { ascending: true }),
    supabase.from('inv_reservations').select('*').order('created_at', { ascending: false }),
    supabase.from('inv_movements').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('inv_transfers').select('*').order('created_at', { ascending: false }),
    supabase.from('inv_tools').select('*').order('asset_tag', { ascending: true }),
    supabase.from('inv_tool_events').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('inv_counts').select('*').order('created_at', { ascending: false }),
    supabase.from('cf_projects').select('*').eq('is_archived', false).order('code', { ascending: true }),
    supabase.from('proc_orders').select('*').order('created_at', { ascending: false }).limit(50),
    supabase.from('proc_order_lines').select('*').order('sort_order', { ascending: true }),
    supabase.from('proc_goods_receipts').select('*').order('created_at', { ascending: false }).limit(50),
  ]);

  if (locRes.error || itemRes.error || balRes.error) {
    return {
      ...EMPTY_DATASET,
      schemaReady: false,
      projects: (projRes.data ?? []) as ProjectRow[],
    };
  }

  return {
    schemaReady: true,
    locations: (locRes.data ?? []) as InvLocationRow[],
    items: ((itemRes.data ?? []) as InvItemRow[]).map((i) => ({
      ...i,
      pack_factor: num(i.pack_factor),
      pieces_per_pack: nullableNum(i.pieces_per_pack),
      min_issue_qty: num(i.min_issue_qty),
      min_stock_qty: num(i.min_stock_qty),
      target_stock_qty: num(i.target_stock_qty),
    })),
    balances: ((balRes.data ?? []) as InvStockBalanceRow[]).map((b) => ({
      ...b,
      usable_qty: num(b.usable_qty),
      held_qty: num(b.held_qty),
      supplier_return_qty: num(b.supplier_return_qty),
      reserved_qty: num(b.reserved_qty),
      in_transit_qty: num(b.in_transit_qty),
      avg_unit_cost_cents: num(b.avg_unit_cost_cents),
    })),
    demands: ((demRes.data ?? []) as InvDemandRow[]).map((d) => ({
      ...d,
      approved_demand_qty: num(d.approved_demand_qty),
      net_issued_qty: num(d.net_issued_qty),
      confirmed_inbound_qty: num(d.confirmed_inbound_qty),
      unconfirmed_inbound_qty: num(d.unconfirmed_inbound_qty),
      open_request_qty: num(d.open_request_qty),
    })),
    reservations: ((resvRes.data ?? []) as InvReservationRow[]).map((r) => ({
      ...r,
      reserved_qty: num(r.reserved_qty),
      consumed_qty: num(r.consumed_qty),
      released_qty: num(r.released_qty),
    })),
    movements: ((movRes.data ?? []) as InvMovementRow[]).map((m) => ({
      ...m,
      pack_factor_snapshot: num(m.pack_factor_snapshot),
      qty: num(m.qty),
      qty_delta_usable: num(m.qty_delta_usable),
      qty_delta_held: num(m.qty_delta_held),
      qty_delta_supplier_return: num(m.qty_delta_supplier_return),
      qty_delta_issued: num(m.qty_delta_issued),
      qty_delta_reserved: num(m.qty_delta_reserved),
      unit_cost_cents: num(m.unit_cost_cents),
    })),
    transfers: ((trfRes.data ?? []) as InvTransferRow[]).map((t) => ({
      ...t,
      before_from_qty: num(t.before_from_qty),
      before_to_qty: num(t.before_to_qty),
      sent_qty: num(t.sent_qty),
      accepted_qty: num(t.accepted_qty),
      held_qty: num(t.held_qty),
      loss_qty: num(t.loss_qty),
    })),
    tools: (toolRes.data ?? []) as InvToolRow[],
    toolEvents: (toolEvRes.data ?? []) as InvToolEventRow[],
    counts: ((cntRes.data ?? []) as InvCountRow[]).map((c) => ({
      ...c,
      ledger_usable_snapshot: num(c.ledger_usable_snapshot),
      ledger_reserved_snapshot: num(c.ledger_reserved_snapshot),
      ledger_net_issued_snapshot: num(c.ledger_net_issued_snapshot),
      initial_physical_qty: nullableNum(c.initial_physical_qty),
      recount_physical_qty: nullableNum(c.recount_physical_qty),
      held_physical_qty: nullableNum(c.held_physical_qty),
    })),
    projects: (projRes.data ?? []) as ProjectRow[],
    procOrders: ((poRes.data ?? []) as ProcOrderRow[]).map((o) => ({
      ...o,
      freight_cents: num(o.freight_cents),
      total_delivered_cents: num(o.total_delivered_cents),
    })),
    procOrderLines: ((poLineRes.data ?? []) as ProcOrderLineRow[]).map((l) => ({
      ...l,
      ordered_packs: num(l.ordered_packs),
      accepted_packs: num(l.accepted_packs),
      rejected_packs: num(l.rejected_packs),
      inspection_packs: num(l.inspection_packs),
      cancelled_packs: num(l.cancelled_packs),
      returned_packs: num(l.returned_packs),
      unit_price_cents: num(l.unit_price_cents),
      line_total_cents: num(l.line_total_cents),
    })),
    procReceipts: ((grRes.data ?? []) as ProcGoodsReceiptRow[]).map((r) => ({
      ...r,
      accepted_value_cents: num(r.accepted_value_cents),
    })),
  };
}
