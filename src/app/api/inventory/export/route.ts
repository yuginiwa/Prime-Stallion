import { NextResponse, type NextRequest } from 'next/server';
import { escapeCsvCell } from '@/domain/cashflow';
import { canAccessInventoryResource } from '@/domain/inventory';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { getInventoryDataset } from '@/lib/inventory/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const kind = request.nextUrl.searchParams.get('kind') ?? 'stock';
  const includeCosts = request.nextUrl.searchParams.get('costs') === '1';

  const perm = canAccessInventoryResource({
    isAuthenticated: true,
    isActiveUser: session.profile.is_active,
    role: session.profile.role,
    requestsCostOrPrivateReceipt: includeCosts,
    canViewSensitiveDocs: session.profile.can_view_sensitive_docs,
  });

  if (!perm.allowed) {
    return NextResponse.json({ error: perm.reason ?? 'Forbidden' }, { status: 403 });
  }

  const dataset = await getInventoryDataset();
  const locMap = new Map(dataset.locations.map((l) => [l.id, l]));
  const itemMap = new Map(dataset.items.map((i) => [i.id, i]));

  const rows: string[][] = [];

  if (kind === 'stock') {
    const header = [
      'Location',
      'Project',
      'Bin',
      'Material Code',
      'Material Name',
      'Lot / Shade',
      'Ownership',
      'Unit',
      'Usable',
      'Reserved',
      'Free',
      'Held',
      'In Transit',
      ...(includeCosts ? ['Avg Unit Cost (PHP)'] : []),
    ];
    rows.push(header);
    for (const b of dataset.balances) {
      const loc = locMap.get(b.location_id);
      const item = itemMap.get(b.item_id);
      const free = Math.max(0, b.usable_qty - b.reserved_qty);
      rows.push([
        loc?.name ?? b.location_id,
        b.project_entitlement_code || loc?.project_code || '',
        b.bin_code,
        item?.material_code ?? '',
        item?.name ?? '',
        b.lot_shade,
        b.ownership_type,
        item?.issue_unit ?? '',
        String(b.usable_qty),
        String(b.reserved_qty),
        String(free),
        String(b.held_qty),
        String(b.in_transit_qty),
        ...(includeCosts ? [(b.avg_unit_cost_cents / 100).toFixed(2)] : []),
      ]);
    }
  } else if (kind === 'movements') {
    rows.push([
      'Reference',
      'Date',
      'Type',
      'Location',
      'Material',
      'Lot / Shade',
      'Unit',
      'Quantity',
      'Usable Delta',
      'Issued Delta',
      'Project',
      'Work Package',
      'Recipient',
      'Reason',
    ]);
    for (const m of dataset.movements) {
      const loc = locMap.get(m.location_id);
      const item = itemMap.get(m.item_id);
      rows.push([
        m.movement_ref,
        m.effective_date,
        m.movement_type,
        loc?.name ?? '',
        item ? `${item.material_code} ${item.name}` : '',
        m.lot_shade,
        m.unit_snapshot,
        String(m.qty),
        String(m.qty_delta_usable),
        String(m.qty_delta_issued),
        m.project_code,
        m.work_code,
        m.recipient_name,
        m.reason,
      ]);
    }
  } else if (kind === 'tools') {
    rows.push([
      'Asset Tag',
      'Tool Name',
      'Model',
      'Serial Number',
      'Ownership',
      'Project',
      'Current Holder',
      'Status',
      'Due Back',
      'Condition',
    ]);
    for (const t of dataset.tools) {
      rows.push([
        t.asset_tag,
        t.name,
        t.model,
        t.serial_number,
        t.ownership_type,
        t.project_code,
        t.current_holder,
        t.status,
        t.due_back_at ?? '',
        t.condition_note,
      ]);
    }
  } else if (kind === 'variances') {
    rows.push([
      'Count Ref',
      'Project',
      'Work Package',
      'Bin',
      'Material',
      'Lot / Shade',
      'Ledger Cutoff',
      'Physical Count',
      'Variance',
      'Status',
      'Investigation Note',
    ]);
    for (const c of dataset.counts) {
      const item = itemMap.get(c.item_id);
      const phys = c.recount_physical_qty ?? c.initial_physical_qty;
      const variance = phys !== null ? phys - c.ledger_usable_snapshot : null;
      rows.push([
        c.count_ref,
        c.project_code,
        c.work_code,
        c.bin_code,
        item ? `${item.material_code} ${item.name}` : '',
        c.lot_shade,
        String(c.ledger_usable_snapshot),
        phys === null ? 'UNCOUNTED' : String(phys),
        variance === null ? '' : String(variance),
        c.status,
        c.investigation_note,
      ]);
    }
  } else {
    return NextResponse.json({ error: 'Unknown export kind' }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (supabase) {
    await supabase.from('inv_audit_events').insert({
      entity_type: 'export',
      event_type: `csv_export_${kind}`,
      actor_id: session.userId,
      details: { kind, include_costs: includeCosts, row_count: rows.length - 1 },
    });
  }

  const csv = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')).join('\r\n');
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="prime-stallion-inventory-${kind}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
