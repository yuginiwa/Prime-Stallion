'use server';

import { revalidatePath } from 'next/cache';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type InvActionState = {
  ok: boolean;
  error?: string;
  message?: string;
  ref?: string;
  reused?: boolean;
};

function revalidateInventory() {
  revalidatePath('/inventory');
  revalidatePath('/inventory/movements/new');
  revalidatePath('/inventory/reservations');
  revalidatePath('/inventory/transfers');
  revalidatePath('/inventory/tools');
  revalidatePath('/inventory/counts');
  revalidatePath('/inventory/reports');
  revalidatePath('/inventory/settings');
  revalidatePath('/portal');
}

function getStr(fd: FormData, key: string): string {
  return String(fd.get(key) ?? '').trim();
}

function getNum(fd: FormData, key: string): number {
  const n = Number(fd.get(key));
  return Number.isFinite(n) ? n : 0;
}

// ============================================================================
// ATOMIC MOVEMENT POSTING (Receive, Direct Issue, Issue, Return, Damaged Hold)
// ============================================================================
export async function postInventoryMovementAction(
  _prev: InvActionState,
  formData: FormData,
): Promise<InvActionState> {
  const session = await requireCashflowSession({ nextPath: '/inventory/movements/new' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot post stock movements.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const movementType = getStr(formData, 'movement_type');
  const locationId = getStr(formData, 'location_id');
  const itemId = getStr(formData, 'item_id');
  const binCode = getStr(formData, 'bin_code') || 'B-02';
  const lotShade = getStr(formData, 'lot_shade') || 'Shade A';
  const qty = getNum(formData, 'qty');
  const demandId = getStr(formData, 'demand_id') || null;
  const parentMovementId = getStr(formData, 'parent_movement_id') || null;
  const recipientName = getStr(formData, 'recipient_name');
  const conditionNote = getStr(formData, 'condition_note');
  const reason = getStr(formData, 'reason');
  const photoRef = getStr(formData, 'photo_ref');
  const effectiveDate = getStr(formData, 'effective_date') || getManilaTodayIso();
  const keepReserved = getStr(formData, 'keep_reserved') !== 'false';
  const ownershipType = getStr(formData, 'ownership_type') || 'company';
  const sourceEventKey = getStr(formData, 'source_event_key') || null;
  const submissionKey = getStr(formData, 'submission_key') || null;
  const rejectedQty = getNum(formData, 'rejected_qty');
  const rejectedInCustody = getStr(formData, 'rejected_in_custody') === 'true';

  if (!locationId || !itemId) {
    return { ok: false, error: 'Select both a location and a catalog item.' };
  }
  if (qty <= 0) {
    return { ok: false, error: 'Quantity must be greater than zero.' };
  }

  const { data, error } = await supabase.rpc('inv_post_movement', {
    p_movement_type: movementType,
    p_location_id: locationId,
    p_item_id: itemId,
    p_bin_code: binCode,
    p_lot_shade: lotShade,
    p_qty: qty,
    p_demand_id: demandId,
    p_parent_movement_id: parentMovementId,
    p_recipient_name: recipientName,
    p_condition_note: conditionNote,
    p_reason: reason,
    p_photo_ref: photoRef,
    p_effective_date: effectiveDate,
    p_keep_reserved: keepReserved,
    p_ownership_type: ownershipType,
    p_source_event_key: sourceEventKey,
    p_submission_key: submissionKey,
    p_rejected_qty: rejectedQty,
    p_rejected_in_custody: rejectedInCustody,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const result = data as { movement_ref?: string; reused?: boolean } | null;
  revalidateInventory();
  return {
    ok: true,
    ref: result?.movement_ref,
    reused: Boolean(result?.reused),
    message: result?.reused
      ? `Duplicate submission prevented — returned existing reference ${result.movement_ref}.`
      : `Posted movement ${result?.movement_ref ?? ''}.`,
  };
}

// ============================================================================
// RESERVATION & DEMAND SUPPLY CONTROLS
// ============================================================================
export async function updateReservationAction(
  _prev: InvActionState,
  formData: FormData,
): Promise<InvActionState> {
  const session = await requireCashflowSession({ nextPath: '/inventory/reservations' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot modify reservations.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const balanceId = getStr(formData, 'balance_id');
  const mode = getStr(formData, 'mode'); // 'reserve' | 'release'
  const qty = getNum(formData, 'qty');

  if (!balanceId || qty <= 0) {
    return { ok: false, error: 'Select a stock lot and positive quantity.' };
  }

  const { data: bal } = await supabase
    .from('inv_stock_balances')
    .select('*')
    .eq('id', balanceId)
    .single();
  if (!bal) return { ok: false, error: 'Stock balance not found.' };

  const usable = Number(bal.usable_qty);
  const currentRes = Number(bal.reserved_qty);
  const free = Math.max(0, usable - currentRes);

  let nextRes = currentRes;
  if (mode === 'reserve') {
    if (qty > free) {
      return { ok: false, error: `Only ${free} free units available to reserve at this lot.` };
    }
    nextRes = currentRes + qty;
  } else {
    if (qty > currentRes) {
      return { ok: false, error: `Only ${currentRes} reserved units can be released.` };
    }
    nextRes = currentRes - qty;
  }

  const { error } = await supabase
    .from('inv_stock_balances')
    .update({ reserved_qty: nextRes, updated_at: new Date().toISOString() })
    .eq('id', balanceId);

  if (error) return { ok: false, error: error.message };

  await supabase.from('inv_audit_events').insert({
    entity_type: 'stock_balance',
    entity_id: balanceId,
    event_type: mode === 'reserve' ? 'reservation_allocated' : 'reservation_released',
    actor_id: session.userId,
    details: { qty, reserved_after: nextRes },
  });

  revalidateInventory();
  return {
    ok: true,
    message: mode === 'reserve' ? `Reserved ${qty} units.` : `Released ${qty} units to free stock.`,
  };
}

export async function updateDemandInboundAction(
  _prev: InvActionState,
  formData: FormData,
): Promise<InvActionState> {
  const session = await requireCashflowSession({ nextPath: '/inventory/reservations' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot update demand supply status.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const demandId = getStr(formData, 'demand_id');
  const action = getStr(formData, 'supply_action'); // 'confirm_unconfirmed' | 'cancel_unconfirmed'
  if (!demandId) return { ok: false, error: 'Demand ID required.' };

  const { data: dem } = await supabase
    .from('inv_demands')
    .select('*')
    .eq('id', demandId)
    .single();
  if (!dem) return { ok: false, error: 'Demand record not found.' };

  const confirmed = Number(dem.confirmed_inbound_qty);
  const unconfirmed = Number(dem.unconfirmed_inbound_qty);

  if (action === 'confirm_unconfirmed') {
    const { error } = await supabase
      .from('inv_demands')
      .update({
        confirmed_inbound_qty: confirmed + unconfirmed,
        unconfirmed_inbound_qty: 0,
        updated_at: new Date().toISOString(),
      })
      .eq('id', demandId);
    if (error) return { ok: false, error: error.message };
    revalidateInventory();
    return {
      ok: true,
      message: `Confirmed ${unconfirmed} inbound units on time. Timing gap reduced accordingly.`,
    };
  }

  if (action === 'cancel_unconfirmed') {
    const { error } = await supabase
      .from('inv_demands')
      .update({
        unconfirmed_inbound_qty: 0,
        updated_at: new Date().toISOString(),
      })
      .eq('id', demandId);
    if (error) return { ok: false, error: error.message };
    revalidateInventory();
    return {
      ok: true,
      message: `Cancelled ${unconfirmed} unconfirmed inbound units. Shortfall is now eligible for a new request.`,
    };
  }

  return { ok: false, error: 'Unknown supply action.' };
}

// ============================================================================
// INTER-SITE TRANSFERS (Dispatch, Partial Receipt, Discrepancy Loss — I13)
// ============================================================================
export async function dispatchTransferAction(
  _prev: InvActionState,
  formData: FormData,
): Promise<InvActionState> {
  const session = await requireCashflowSession({ nextPath: '/inventory/transfers' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot dispatch transfers.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const fromLocationId = getStr(formData, 'from_location_id');
  const toLocationId = getStr(formData, 'to_location_id');
  const itemId = getStr(formData, 'item_id');
  const lotShade = getStr(formData, 'lot_shade') || 'Batch 26-12';
  const sentQty = getNum(formData, 'sent_qty');
  const carrierVehicle = getStr(formData, 'carrier_vehicle') || 'Company delivery truck';
  const ownerName = getStr(formData, 'owner_name') || session.profile.full_name;
  const expectedArrival = getStr(formData, 'expected_arrival') || getManilaTodayIso();

  if (!fromLocationId || !toLocationId || fromLocationId === toLocationId) {
    return { ok: false, error: 'Choose distinct source and destination locations.' };
  }
  if (!itemId || sentQty <= 0) {
    return { ok: false, error: 'Choose an item and positive dispatch quantity.' };
  }

  const [{ data: fromBal }, { data: toBal }, { data: item }] = await Promise.all([
    supabase
      .from('inv_stock_balances')
      .select('*')
      .eq('location_id', fromLocationId)
      .eq('item_id', itemId)
      .order('usable_qty', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('inv_stock_balances')
      .select('*')
      .eq('location_id', toLocationId)
      .eq('item_id', itemId)
      .order('usable_qty', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from('inv_items').select('*').eq('id', itemId).single(),
  ]);

  if (!fromBal || !item) {
    return { ok: false, error: 'No usable stock found at source location for this item.' };
  }
  const sourceUsable = Number(fromBal.usable_qty);
  const sourceFree = sourceUsable - Number(fromBal.reserved_qty);
  if (sentQty > sourceFree) {
    return {
      ok: false,
      error: `Only ${sourceFree} unreserved units are free to dispatch at source.`,
    };
  }
  if (fromBal.ownership_type === 'client_supplied') {
    return {
      ok: false,
      error: 'Client-supplied stock cannot be transferred to another project without explicit authorization.',
    };
  }

  const ref = `TR-${String(Date.now()).slice(-4)}`;
  const destBefore = Number(toBal?.usable_qty ?? 0);

  // Move from source usable into source in_transit_qty (keeps company total constant)
  const { error: balErr } = await supabase
    .from('inv_stock_balances')
    .update({
      usable_qty: sourceUsable - sentQty,
      in_transit_qty: Number(fromBal.in_transit_qty) + sentQty,
      updated_at: new Date().toISOString(),
    })
    .eq('id', fromBal.id);
  if (balErr) return { ok: false, error: balErr.message };

  const { error: trErr } = await supabase.from('inv_transfers').insert({
    transfer_ref: ref,
    from_location_id: fromLocationId,
    to_location_id: toLocationId,
    item_id: itemId,
    from_bin: fromBal.bin_code,
    to_bin: toBal?.bin_code ?? 'B-01',
    lot_shade: fromBal.lot_shade || lotShade,
    ownership_type: fromBal.ownership_type,
    unit_snapshot: item.issue_unit,
    before_from_qty: sourceUsable,
    before_to_qty: destBefore,
    sent_qty: sentQty,
    accepted_qty: 0,
    held_qty: 0,
    loss_qty: 0,
    carrier_vehicle: carrierVehicle,
    owner_name: ownerName,
    expected_arrival: expectedArrival,
    status: 'in_transit',
    created_by: session.userId,
    approved_by: session.userId,
  });
  if (trErr) return { ok: false, error: trErr.message };

  revalidateInventory();
  return { ok: true, ref, message: `Dispatched transfer ${ref} (${sentQty} ${item.issue_unit}).` };
}

export async function receiveTransferBalanceAction(
  _prev: InvActionState,
  formData: FormData,
): Promise<InvActionState> {
  const session = await requireCashflowSession({ nextPath: '/inventory/transfers' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot receive transfers.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const transferId = getStr(formData, 'transfer_id');
  const acceptNow = getNum(formData, 'accept_qty');
  const heldNow = getNum(formData, 'held_qty');
  const lossNow = getNum(formData, 'loss_qty');
  const note = getStr(formData, 'discrepancy_note');

  const { data: tr } = await supabase.from('inv_transfers').select('*').eq('id', transferId).single();
  if (!tr) return { ok: false, error: 'Transfer not found.' };

  const remaining =
    Number(tr.sent_qty) - Number(tr.accepted_qty) - Number(tr.held_qty) - Number(tr.loss_qty);
  const deltaTotal = acceptNow + heldNow + lossNow;

  if (deltaTotal <= 0) {
    return { ok: false, error: 'Enter at least one accepted, held, or loss quantity.' };
  }
  if (deltaTotal > remaining) {
    return { ok: false, error: `Only ${remaining} units remain in transit on ${tr.transfer_ref}.` };
  }
  if (lossNow > 0 && session.profile.role !== 'admin') {
    return { ok: false, error: 'Only an Admin can record an approved transfer loss.' };
  }

  // Decrease in_transit on source balance
  const { data: fromBal } = await supabase
    .from('inv_stock_balances')
    .select('*')
    .eq('location_id', tr.from_location_id)
    .eq('item_id', tr.item_id)
    .eq('lot_shade', tr.lot_shade)
    .limit(1)
    .maybeSingle();

  if (fromBal) {
    await supabase
      .from('inv_stock_balances')
      .update({
        in_transit_qty: Math.max(0, Number(fromBal.in_transit_qty) - deltaTotal),
        updated_at: new Date().toISOString(),
      })
      .eq('id', fromBal.id);
  }

  // Increase usable / held at destination balance
  const { data: toBal } = await supabase
    .from('inv_stock_balances')
    .select('*')
    .eq('location_id', tr.to_location_id)
    .eq('item_id', tr.item_id)
    .eq('lot_shade', tr.lot_shade)
    .limit(1)
    .maybeSingle();

  if (toBal) {
    await supabase
      .from('inv_stock_balances')
      .update({
        usable_qty: Number(toBal.usable_qty) + acceptNow,
        held_qty: Number(toBal.held_qty) + heldNow,
        updated_at: new Date().toISOString(),
      })
      .eq('id', toBal.id);
  } else {
    await supabase.from('inv_stock_balances').insert({
      location_id: tr.to_location_id,
      item_id: tr.item_id,
      bin_code: tr.to_bin || 'B-01',
      lot_shade: tr.lot_shade,
      ownership_type: tr.ownership_type,
      usable_qty: acceptNow,
      held_qty: heldNow,
    });
  }

  const newAccepted = Number(tr.accepted_qty) + acceptNow;
  const newHeld = Number(tr.held_qty) + heldNow;
  const newLoss = Number(tr.loss_qty) + lossNow;
  const stillInTransit = Number(tr.sent_qty) - newAccepted - newHeld - newLoss;

  await supabase
    .from('inv_transfers')
    .update({
      accepted_qty: newAccepted,
      held_qty: newHeld,
      loss_qty: newLoss,
      discrepancy_note: note || tr.discrepancy_note,
      status: stillInTransit === 0 ? 'reconciled' : 'partially_received',
      last_received_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', transferId);

  revalidateInventory();
  return {
    ok: true,
    message:
      stillInTransit === 0
        ? `Transfer ${tr.transfer_ref} fully reconciled.`
        : `Recorded receipt on ${tr.transfer_ref}. ${stillInTransit} still in transit.`,
  };
}

// ============================================================================
// TOOL CUSTODY ACTIONS (I17 / I18)
// ============================================================================
export async function checkoutToolAction(
  _prev: InvActionState,
  formData: FormData,
): Promise<InvActionState> {
  const session = await requireCashflowSession({ nextPath: '/inventory/tools' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot check out tools.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const toolId = getStr(formData, 'tool_id');
  const custodian = getStr(formData, 'custodian');
  const projectCode = getStr(formData, 'project_code');
  const workArea = getStr(formData, 'work_area');
  const dueBack = getStr(formData, 'due_back_at') || getManilaTodayIso();
  const conditionNote = getStr(formData, 'condition_note') || 'Good';
  const photoRef = getStr(formData, 'photo_ref');

  if (!toolId || !custodian) {
    return { ok: false, error: 'Select an available tool and enter the custodian name.' };
  }

  const { data, error } = await supabase.rpc('inv_checkout_tool', {
    p_tool_id: toolId,
    p_custodian: custodian,
    p_project_code: projectCode,
    p_work_area: workArea,
    p_due_back_at: dueBack,
    p_condition_note: conditionNote,
    p_photo_ref: photoRef,
  });

  if (error) return { ok: false, error: error.message };
  revalidateInventory();
  return {
    ok: true,
    message: `Checked out ${(data as { asset_tag?: string } | null)?.asset_tag ?? 'tool'} to ${custodian}.`,
  };
}

export async function returnToolAction(
  _prev: InvActionState,
  formData: FormData,
): Promise<InvActionState> {
  const session = await requireCashflowSession({ nextPath: '/inventory/tools' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot record tool returns.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const toolId = getStr(formData, 'tool_id');
  const locationId = getStr(formData, 'return_location_id') || null;
  const condition = getStr(formData, 'condition_on_arrival'); // 'available' | 'under_inspection' | 'out_of_service'
  const conditionNote = getStr(formData, 'condition_note') || 'Returned to site store';
  const photoRef = getStr(formData, 'photo_ref');

  const { data: tool } = await supabase.from('inv_tools').select('*').eq('id', toolId).single();
  if (!tool) return { ok: false, error: 'Tool asset not found.' };

  const nextStatus =
    condition === 'available'
      ? 'available'
      : condition === 'out_of_service'
        ? 'out_of_service'
        : 'under_inspection';

  const { error } = await supabase
    .from('inv_tools')
    .update({
      status: nextStatus,
      current_holder: 'Site store',
      current_location_id: locationId ?? tool.current_location_id,
      due_back_at: null,
      condition_note: conditionNote,
      photo_ref: photoRef || tool.photo_ref,
      inspection_reviewer: nextStatus === 'under_inspection' ? 'Site Engineer / Admin' : '',
      updated_at: new Date().toISOString(),
    })
    .eq('id', toolId);

  if (error) return { ok: false, error: error.message };

  await supabase.from('inv_tool_events').insert({
    tool_id: toolId,
    event_type: nextStatus === 'out_of_service' ? 'out_of_service' : 'return',
    from_holder: tool.current_holder,
    to_holder: 'Site store',
    location_id: locationId ?? tool.current_location_id,
    condition_note:
      nextStatus === 'under_inspection'
        ? `Returned to inspection hold: ${conditionNote}`
        : conditionNote,
    photo_ref: photoRef,
    event_date: getManilaTodayIso(),
    actor_id: session.userId,
  });

  revalidateInventory();
  return {
    ok: true,
    message:
      nextStatus === 'available'
        ? `${tool.asset_tag} returned and marked Available.`
        : `${tool.asset_tag} placed on hold (${nextStatus}) until cleared by reviewer.`,
  };
}

export async function clearToolInspectionAction(
  _prev: InvActionState,
  formData: FormData,
): Promise<InvActionState> {
  const session = await requireCashflowSession({ nextPath: '/inventory/tools' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only an Admin reviewer can clear an inspection hold.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const toolId = getStr(formData, 'tool_id');
  const note = getStr(formData, 'clearance_note') || 'Inspected and cleared for checkout';

  const { data: tool } = await supabase.from('inv_tools').select('*').eq('id', toolId).single();
  if (!tool) return { ok: false, error: 'Tool not found.' };

  const { error } = await supabase
    .from('inv_tools')
    .update({
      status: 'available',
      condition_note: note,
      inspection_reviewer: session.profile.full_name,
      updated_at: new Date().toISOString(),
    })
    .eq('id', toolId);

  if (error) return { ok: false, error: error.message };

  await supabase.from('inv_tool_events').insert({
    tool_id: toolId,
    event_type: 'inspection_clear',
    from_holder: 'Inspection hold',
    to_holder: 'Site store',
    location_id: tool.current_location_id,
    condition_note: note,
    event_date: getManilaTodayIso(),
    actor_id: session.userId,
  });

  revalidateInventory();
  return { ok: true, message: `${tool.asset_tag} cleared and returned to Available.` };
}

export async function createToolAction(
  _prev: InvActionState,
  formData: FormData,
): Promise<InvActionState> {
  const session = await requireCashflowSession({ nextPath: '/inventory/tools' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot register tools.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const assetTag = getStr(formData, 'asset_tag').toUpperCase();
  const name = getStr(formData, 'name');
  const model = getStr(formData, 'model');
  const serialNumber = getStr(formData, 'serial_number');
  const ownershipType = getStr(formData, 'ownership_type') === 'rented' ? 'rented' : 'company';
  const rentalProvider = getStr(formData, 'rental_provider');
  const locationId = getStr(formData, 'home_location_id') || null;
  const projectCode = getStr(formData, 'project_code');

  if (!assetTag || !name) {
    return { ok: false, error: 'Asset tag and tool name are required.' };
  }

  const { error } = await supabase.from('inv_tools').insert({
    asset_tag: assetTag,
    name,
    model,
    serial_number: serialNumber,
    ownership_type: ownershipType,
    rental_provider: rentalProvider,
    home_location_id: locationId,
    current_location_id: locationId,
    project_code: projectCode,
    current_holder: 'Site store',
    status: 'available',
    created_by: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidateInventory();
  return { ok: true, message: `Registered tool ${assetTag} (${name}).` };
}

// ============================================================================
// BLIND PHYSICAL COUNTS & ADJUSTMENT APPROVALS (I14 / I15)
// ============================================================================
export async function submitBlindCountAction(
  _prev: InvActionState,
  formData: FormData,
): Promise<InvActionState> {
  const session = await requireCashflowSession({ nextPath: '/inventory/counts' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot submit physical counts.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const balanceId = getStr(formData, 'balance_id');
  const rawPhysical = getStr(formData, 'physical_qty');
  const heldQty = getStr(formData, 'held_qty') === '' ? 0 : getNum(formData, 'held_qty');
  const note = getStr(formData, 'investigation_note');

  if (!balanceId) return { ok: false, error: 'Select a location & material bin to count.' };

  // I15: Blank means uncounted! Only explicit "0" is a valid zero count.
  if (rawPhysical === '') {
    return {
      ok: false,
      error: 'Count left blank — write 0 if none are found, or enter the physical count before submitting.',
    };
  }
  const physicalQty = Number(rawPhysical);
  if (!Number.isFinite(physicalQty) || physicalQty < 0) {
    return { ok: false, error: 'Physical count must be 0 or greater.' };
  }

  const { data: bal } = await supabase
    .from('inv_stock_balances')
    .select('*')
    .eq('id', balanceId)
    .single();
  if (!bal) return { ok: false, error: 'Stock balance not found.' };

  const { data: dem } = await supabase
    .from('inv_demands')
    .select('*')
    .eq('location_id', bal.location_id)
    .eq('item_id', bal.item_id)
    .eq('status', 'open')
    .limit(1)
    .maybeSingle();

  const ref = `CT-${String(Date.now()).slice(-4)}`;
  const variance = physicalQty - Number(bal.usable_qty);

  const { error } = await supabase.from('inv_counts').insert({
    count_ref: ref,
    location_id: bal.location_id,
    bin_code: bal.bin_code,
    item_id: bal.item_id,
    lot_shade: bal.lot_shade,
    stock_balance_id: bal.id,
    demand_id: dem?.id ?? null,
    project_code: dem?.project_code ?? bal.project_entitlement_code ?? '',
    work_code: dem?.work_code ?? '',
    ledger_usable_snapshot: Number(bal.usable_qty),
    ledger_reserved_snapshot: Number(bal.reserved_qty),
    ledger_net_issued_snapshot: Number(dem?.net_issued_qty ?? 0),
    initial_physical_qty: physicalQty,
    recount_physical_qty: null,
    held_physical_qty: heldQty,
    movement_check_complete: true,
    investigation_note: note || (variance === 0 ? 'Physical count matches ledger.' : 'Variance flagged for review.'),
    status: variance === 0 ? 'approved' : 'pending_approval',
    counter_id: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidateInventory();
  return {
    ok: true,
    ref,
    message:
      variance === 0
        ? `Count ${ref} submitted — matches ledger (${physicalQty}).`
        : `Count ${ref} recorded with variance ${variance > 0 ? `+${variance}` : variance}. Pending Admin review.`,
  };
}

export async function reviewCountAdjustmentAction(
  _prev: InvActionState,
  formData: FormData,
): Promise<InvActionState> {
  const session = await requireCashflowSession({ nextPath: '/inventory/counts' });
  const decision = getStr(formData, 'decision'); // 'recount' | 'approve' | 'reject'
  const countId = getStr(formData, 'count_id');
  const note = getStr(formData, 'review_note');

  if (decision !== 'recount' && session.profile.role !== 'admin') {
    return { ok: false, error: 'Only an Admin reviewer can approve or reject stock adjustments.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const { data: cnt } = await supabase.from('inv_counts').select('*').eq('id', countId).single();
  if (!cnt) return { ok: false, error: 'Count sheet not found.' };

  if (decision === 'recount') {
    await supabase
      .from('inv_counts')
      .update({
        status: 'recount_requested',
        investigation_note: note || 'Independent second count requested.',
      })
      .eq('id', countId);
    revalidateInventory();
    return { ok: true, message: `Independent recount requested on ${cnt.count_ref}.` };
  }

  if (decision === 'reject') {
    await supabase
      .from('inv_counts')
      .update({
        status: 'rejected',
        reviewer_id: session.userId,
        reviewed_at: new Date().toISOString(),
        investigation_note: note || 'Proposed adjustment rejected; stock balance unchanged.',
      })
      .eq('id', countId);
    revalidateInventory();
    return { ok: true, message: `Count ${cnt.count_ref} rejected. Stock balance unchanged.` };
  }

  // Approve: post a separate compensating count_adjustment movement and adjust usable + reserved together (I14)
  const physical =
    cnt.recount_physical_qty !== null ? Number(cnt.recount_physical_qty) : Number(cnt.initial_physical_qty ?? 0);
  const ledger = Number(cnt.ledger_usable_snapshot);
  const delta = physical - ledger;

  if (cnt.stock_balance_id && delta !== 0) {
    const { data: bal } = await supabase
      .from('inv_stock_balances')
      .select('*')
      .eq('id', cnt.stock_balance_id)
      .single();

    if (bal) {
      const nextUsable = Math.max(0, Number(bal.usable_qty) + delta);
      const nextReserved =
        delta < 0
          ? Math.max(0, Math.min(nextUsable, Number(bal.reserved_qty) + delta))
          : Math.min(nextUsable, Number(bal.reserved_qty));

      await supabase
        .from('inv_stock_balances')
        .update({
          usable_qty: nextUsable,
          reserved_qty: nextReserved,
          updated_at: new Date().toISOString(),
        })
        .eq('id', bal.id);

      const { data: item } = await supabase
        .from('inv_items')
        .select('issue_unit, pack_factor')
        .eq('id', cnt.item_id)
        .single();

      const adjRef = `AD-${String(Date.now()).slice(-4)}`;
      const { data: mov } = await supabase
        .from('inv_movements')
        .insert({
          movement_ref: adjRef,
          movement_type: 'count_adjustment',
          location_id: cnt.location_id,
          item_id: cnt.item_id,
          stock_balance_id: bal.id,
          demand_id: cnt.demand_id,
          source_event_key: `count_adj:${cnt.id}`,
          lot_shade: cnt.lot_shade,
          bin_code: cnt.bin_code,
          unit_snapshot: item?.issue_unit ?? 'box',
          pack_factor_snapshot: Number(item?.pack_factor ?? 1),
          qty: Math.abs(delta),
          qty_delta_usable: delta,
          qty_delta_reserved: nextReserved - Number(bal.reserved_qty),
          project_code: cnt.project_code,
          work_code: cnt.work_code,
          reason: note || `Approved count adjustment from ${cnt.count_ref}`,
          effective_date: getManilaTodayIso(),
          actor_id: session.userId,
          approved_by: session.userId,
        })
        .select('id')
        .single();

      await supabase
        .from('inv_counts')
        .update({
          status: 'approved',
          reviewer_id: session.userId,
          reviewed_at: new Date().toISOString(),
          adjustment_movement_id: mov?.id ?? null,
          investigation_note: note || cnt.investigation_note,
        })
        .eq('id', countId);
    }
  } else {
    await supabase
      .from('inv_counts')
      .update({
        status: 'approved',
        reviewer_id: session.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', countId);
  }

  revalidateInventory();
  return {
    ok: true,
    message: `Approved ${cnt.count_ref}. Separate adjustment posted and affected reservation updated.`,
  };
}

// ============================================================================
// SETTINGS: LOCATIONS & CATALOG ITEMS
// ============================================================================
export async function saveLocationAction(
  _prev: InvActionState,
  formData: FormData,
): Promise<InvActionState> {
  const session = await requireCashflowSession({ nextPath: '/inventory/settings' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only Admin users can register inventory locations.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const code = getStr(formData, 'code').toUpperCase();
  const name = getStr(formData, 'name');
  const locationType = getStr(formData, 'location_type') || 'site_store';
  const projectCode = getStr(formData, 'project_code');
  const projectName = getStr(formData, 'project_name');
  const defaultBin = getStr(formData, 'default_bin') || 'B-01';
  const custodianName = getStr(formData, 'custodian_name');
  const backupName = getStr(formData, 'backup_custodian_name');

  if (!code || !name) return { ok: false, error: 'Location code and name are required.' };

  const { error } = await supabase.from('inv_locations').upsert(
    {
      code,
      name,
      location_type: locationType,
      project_code: projectCode,
      project_name: projectName,
      default_bin: defaultBin,
      custodian_name: custodianName,
      backup_custodian_name: backupName,
      created_by: session.userId,
    },
    { onConflict: 'code' },
  );

  if (error) return { ok: false, error: error.message };
  revalidateInventory();
  return { ok: true, message: `Saved location ${code} · ${name}.` };
}

export async function saveCatalogItemAction(
  _prev: InvActionState,
  formData: FormData,
): Promise<InvActionState> {
  const session = await requireCashflowSession({ nextPath: '/inventory/settings' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only Admin users can manage the material catalog.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const materialCode = getStr(formData, 'material_code').toUpperCase();
  const name = getStr(formData, 'name');
  const specification = getStr(formData, 'specification');
  const itemFamily = getStr(formData, 'item_family') || 'finishes';
  const trackingMethod = getStr(formData, 'tracking_method') || 'lot_shade';
  const baseUnit = getStr(formData, 'base_unit') || 'm2';
  const purchaseUnit = getStr(formData, 'purchase_unit') || 'box';
  const issueUnit = getStr(formData, 'issue_unit') || 'box';
  const packFactor = getNum(formData, 'pack_factor') || 1;
  const conversionVerified = getStr(formData, 'conversion_verified') === 'true';
  const requiresLotShade = getStr(formData, 'requires_lot_shade') === 'true';
  const requiresWholeUnit = getStr(formData, 'requires_whole_unit') !== 'false';
  const minStockQty = getNum(formData, 'min_stock_qty');
  const targetStockQty = getNum(formData, 'target_stock_qty');

  if (!materialCode || !name) return { ok: false, error: 'Material code and name are required.' };

  const { error } = await supabase.from('inv_items').upsert(
    {
      material_code: materialCode,
      name,
      specification,
      item_family: itemFamily,
      tracking_method: trackingMethod,
      base_unit: baseUnit,
      purchase_unit: purchaseUnit,
      issue_unit: issueUnit,
      pack_factor: packFactor,
      conversion_verified: conversionVerified,
      requires_lot_shade: requiresLotShade,
      requires_whole_unit: requiresWholeUnit,
      min_stock_qty: minStockQty,
      target_stock_qty: targetStockQty,
      created_by: session.userId,
    },
    { onConflict: 'material_code' },
  );

  if (error) return { ok: false, error: error.message };
  revalidateInventory();
  return { ok: true, message: `Saved catalog item ${materialCode} · ${name}.` };
}
