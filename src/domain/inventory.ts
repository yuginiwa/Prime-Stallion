import type { UserRole } from '@/domain/cashflow';

// ============================================================================
// PRIME STALLION INVENTORY MANAGEMENT DOMAIN ENGINE
// Pure, deterministic stock-ledger math, demand coverage, transfers, tools,
// blind physical counts, and closeout checks covering Acceptance Tests I01–I20.
// ============================================================================

export type InvLocationType = 'warehouse' | 'site_store' | 'cage' | 'bin';
export type InvItemFamily = 'finishes' | 'cement_packaged' | 'bulk' | 'bars_pipes' | 'consumables';
export type InvTrackingMethod = 'lot_shade' | 'batch_shelf' | 'bulk' | 'length_piece' | 'consumable';
export type InvOwnershipType = 'company' | 'client_supplied' | 'supplier_held' | 'rented';

export type InvMovementType =
  | 'opening'
  | 'receipt'
  | 'direct_issue'
  | 'issue'
  | 'return_usable'
  | 'return_damaged'
  | 'transfer_dispatch'
  | 'transfer_receive'
  | 'transfer_loss'
  | 'count_adjustment'
  | 'hold_release'
  | 'break_pack';

export type InvTransferStatus =
  | 'requested'
  | 'approved'
  | 'in_transit'
  | 'partially_received'
  | 'reconciled';

export type InvToolStatus =
  | 'available'
  | 'checked_out'
  | 'in_transit'
  | 'under_inspection'
  | 'out_of_service'
  | 'missing'
  | 'retired';

export type InvCountStatus =
  | 'open'
  | 'counted'
  | 'recount_requested'
  | 'pending_approval'
  | 'approved'
  | 'rejected';

export type InvLocationRow = {
  id: string;
  code: string;
  name: string;
  location_type: InvLocationType;
  cf_project_id: string | null;
  pm_project_id: string | null;
  project_code: string;
  project_name: string;
  default_bin: string;
  custodian_name: string;
  backup_custodian_name: string;
  address_note: string;
  is_active: boolean;
  is_sample: boolean;
};

export type InvItemRow = {
  id: string;
  material_code: string;
  name: string;
  specification: string;
  item_family: InvItemFamily;
  tracking_method: InvTrackingMethod;
  base_unit: string;
  purchase_unit: string;
  issue_unit: string;
  pack_factor: number;
  pieces_per_pack: number | null;
  conversion_verified: boolean;
  conversion_effective_date: string;
  min_issue_qty: number;
  requires_lot_shade: boolean;
  requires_whole_unit: boolean;
  min_stock_qty: number;
  target_stock_qty: number;
  ownership_default: InvOwnershipType;
  permitted_alternatives: string;
  is_active: boolean;
  is_sample: boolean;
};

export type InvStockBalanceRow = {
  id: string;
  location_id: string;
  item_id: string;
  bin_code: string;
  lot_shade: string;
  ownership_type: InvOwnershipType;
  project_entitlement_code: string;
  usable_qty: number;
  held_qty: number;
  supplier_return_qty: number;
  reserved_qty: number;
  in_transit_qty: number;
  avg_unit_cost_cents: number;
  expiry_date: string | null;
  updated_at: string;
};

export type InvDemandRow = {
  id: string;
  demand_ref: string;
  cf_project_id: string | null;
  pm_project_id: string | null;
  location_id: string | null;
  item_id: string;
  project_code: string;
  project_name: string;
  zone_name: string;
  work_code: string;
  required_lot_shade: string;
  need_date: string;
  approved_demand_qty: number;
  net_issued_qty: number;
  confirmed_inbound_qty: number;
  unconfirmed_inbound_qty: number;
  open_request_qty: number;
  linked_po_ref: string;
  linked_po_id: string | null;
  notes: string;
  status: 'open' | 'closed';
};

export type InvReservationRow = {
  id: string;
  demand_id: string;
  stock_balance_id: string;
  location_id: string;
  item_id: string;
  project_code: string;
  work_code: string;
  lot_shade: string;
  reserved_qty: number;
  consumed_qty: number;
  released_qty: number;
  status: 'active' | 'consumed' | 'released';
};

export type InvMovementRow = {
  id: string;
  movement_ref: string;
  movement_type: InvMovementType;
  location_id: string;
  destination_location_id: string | null;
  item_id: string;
  stock_balance_id: string | null;
  demand_id: string | null;
  parent_movement_id: string | null;
  source_event_key: string | null;
  submission_key: string | null;
  lot_shade: string;
  bin_code: string;
  ownership_type: string;
  unit_snapshot: string;
  pack_factor_snapshot: number;
  qty: number;
  qty_delta_usable: number;
  qty_delta_held: number;
  qty_delta_supplier_return: number;
  qty_delta_issued: number;
  qty_delta_reserved: number;
  unit_cost_cents: number;
  recipient_name: string;
  project_code: string;
  work_code: string;
  condition_note: string;
  reason: string;
  photo_ref: string;
  effective_date: string;
  actor_id: string;
  approved_by: string | null;
  created_at: string;
};

export type InvTransferRow = {
  id: string;
  transfer_ref: string;
  revision_no: number;
  from_location_id: string;
  to_location_id: string;
  item_id: string;
  from_bin: string;
  to_bin: string;
  lot_shade: string;
  ownership_type: string;
  unit_snapshot: string;
  before_from_qty: number;
  before_to_qty: number;
  sent_qty: number;
  accepted_qty: number;
  held_qty: number;
  loss_qty: number;
  carrier_vehicle: string;
  owner_name: string;
  discrepancy_note: string;
  follow_up_owner: string;
  follow_up_due_date: string | null;
  status: InvTransferStatus;
  dispatched_at: string;
  expected_arrival: string | null;
  last_received_at: string | null;
  created_at: string;
};

export type InvToolRow = {
  id: string;
  asset_tag: string;
  name: string;
  model: string;
  serial_number: string;
  ownership_type: 'company' | 'rented';
  rental_provider: string;
  rental_offhire_ref: string;
  home_location_id: string | null;
  current_location_id: string | null;
  cf_project_id: string | null;
  project_code: string;
  current_holder: string;
  work_area: string;
  accessories: string;
  status: InvToolStatus;
  checked_out_at: string | null;
  due_back_at: string | null;
  condition_note: string;
  photo_ref: string;
  inspection_reviewer: string;
  is_sample: boolean;
};

export type InvToolEventRow = {
  id: string;
  tool_id: string;
  event_type:
    | 'checkout'
    | 'return'
    | 'handover'
    | 'inspection_clear'
    | 'out_of_service'
    | 'missing_report'
    | 'off_hire'
    | 'note';
  from_holder: string;
  to_holder: string;
  location_id: string | null;
  condition_note: string;
  photo_ref: string;
  due_back_at: string | null;
  event_date: string;
  created_at: string;
};

export type InvCountRow = {
  id: string;
  count_ref: string;
  location_id: string;
  bin_code: string;
  item_id: string;
  lot_shade: string;
  stock_balance_id: string | null;
  demand_id: string | null;
  project_code: string;
  work_code: string;
  cutoff_at: string;
  ledger_usable_snapshot: number;
  ledger_reserved_snapshot: number;
  ledger_net_issued_snapshot: number;
  initial_physical_qty: number | null;
  recount_physical_qty: number | null;
  held_physical_qty: number | null;
  movement_check_complete: boolean;
  investigation_note: string;
  status: InvCountStatus;
  counter_id: string | null;
  recount_by: string | null;
  reviewer_id: string | null;
  adjustment_movement_id: string | null;
  created_at: string;
  reviewed_at: string | null;
};

export const LOCATION_TYPE_LABELS: Record<InvLocationType, string> = {
  warehouse: 'Central Warehouse',
  site_store: 'Site Store',
  cage: 'Site Cage',
  bin: 'Storage Bin',
};

export const OWNERSHIP_LABELS: Record<InvOwnershipType, string> = {
  company: 'Company-owned',
  client_supplied: 'Client-supplied',
  supplier_held: 'Supplier-held',
  rented: 'Rented',
};

export const MOVEMENT_TYPE_LABELS: Record<InvMovementType, string> = {
  opening: 'Opening stock',
  receipt: 'Procurement receipt',
  direct_issue: 'Direct issue',
  issue: 'Issue to crew',
  return_usable: 'Unused return',
  return_damaged: 'Damaged return to hold',
  transfer_dispatch: 'Transfer dispatch',
  transfer_receive: 'Transfer receipt',
  transfer_loss: 'Approved transfer loss',
  count_adjustment: 'Count adjustment',
  hold_release: 'Hold release',
  break_pack: 'Break-pack conversion',
};

export const TOOL_STATUS_LABELS: Record<InvToolStatus, string> = {
  available: 'Available',
  checked_out: 'On loan',
  in_transit: 'In transit',
  under_inspection: 'On hold',
  out_of_service: 'Out of service',
  missing: 'Missing',
  retired: 'Retired',
};

export const COUNT_STATUS_LABELS: Record<InvCountStatus, string> = {
  open: 'Open',
  counted: 'Counted',
  recount_requested: 'Recount requested',
  pending_approval: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
};

export function formatInvUnit(qty: number, unit: string): string {
  const clean = Number.isInteger(qty) ? String(qty) : qty.toFixed(2).replace(/\.?0+$/, '');
  const u = unit.trim().toLowerCase();
  if (qty === 1 || qty === -1) return `${clean} ${u}`;
  if (u === 'box') return `${clean} boxes`;
  if (u === 'bag') return `${clean} bags`;
  if (u === 'pack') return `${clean} packs`;
  if (u === 'piece' || u === 'pc') return `${clean} pcs`;
  if (u.endsWith('s') || u === 'm2' || u === 'kg' || u === 'm3') return `${clean} ${u}`;
  return `${clean} ${u}s`;
}

// ============================================================================
// I01: CUTOVER DUPLICATE IMPORT GUARD
// Never import both an opening quantity and the historical receipt that created it.
// ============================================================================
export function validateCutoverImport(params: {
  existingSourceEventKeys: string[];
  cutoverOpenedReceipts: string[];
  incomingSourceEventKey: string;
  incomingReceiptRef?: string;
}): { allowed: boolean; reason?: string; duplicateOf?: string } {
  const key = params.incomingSourceEventKey.trim();
  if (key && params.existingSourceEventKeys.includes(key)) {
    return {
      allowed: false,
      duplicateOf: key,
      reason: `Event "${key}" was already posted. Returning original movement to prevent duplicate stock.`,
    };
  }
  const ref = (params.incomingReceiptRef ?? '').trim().toUpperCase();
  if (ref && params.cutoverOpenedReceipts.map((r) => r.trim().toUpperCase()).includes(ref)) {
    return {
      allowed: false,
      duplicateOf: ref,
      reason: `Receipt "${ref}" is already included in the approved opening stock balance at cutover.`,
    };
  }
  return { allowed: true };
}

// ============================================================================
// I02 / I03: PROCUREMENT RECEIPT TO STOCK BALANCE EVALUATION
// Rejected boxes never enter usable stock; remaining due = ordered - accepted.
// ============================================================================
export function evaluateProcurementReceiptToStock(params: {
  orderedQty: number;
  alreadyAcceptedQty?: number;
  arrivedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  inspectionQty?: number;
  rejectedReturnedWithSupplier?: boolean;
  openingUsableQty?: number;
  otherInboundQty?: number;
}) {
  const inspectionQty = params.inspectionQty ?? 0;
  const accounted = params.acceptedQty + params.rejectedQty + inspectionQty;
  if (Math.abs(accounted - params.arrivedQty) > 0.0001) {
    return {
      valid: false as const,
      error: `Accepted (${params.acceptedQty}) + Rejected (${params.rejectedQty}) + Inspection (${inspectionQty}) must equal Arrived (${params.arrivedQty}).`,
    };
  }
  const priorAccepted = params.alreadyAcceptedQty ?? 0;
  if (priorAccepted + params.acceptedQty > params.orderedQty) {
    return {
      valid: false as const,
      error: 'Accepted quantity cannot exceed ordered PO quantity.',
    };
  }

  const opening = params.openingUsableQty ?? 0;
  const usableAdded = params.acceptedQty;
  const totalUsableInStore = opening + usableAdded;
  const stillDueOnPo = Math.max(0, params.orderedQty - (priorAccepted + params.acceptedQty));
  const heldAdded = inspectionQty;
  const supplierReturnCustodyAdded = params.rejectedReturnedWithSupplier ? 0 : params.rejectedQty;
  const totalStillOnOrder = stillDueOnPo + (params.otherInboundQty ?? 0);

  return {
    valid: true as const,
    usableAdded,
    totalUsableInStore,
    stillDueOnPo,
    otherInboundKeptSeparate: params.otherInboundQty ?? 0,
    totalStillOnOrder,
    heldAdded,
    supplierReturnCustodyAdded,
    rejectedAddedToUsable: 0,
  };
}

// ============================================================================
// I04 / I05: CLEAR STOCK BALANCES (NEVER DOUBLE-SUBTRACT RESERVATIONS)
// ============================================================================
export function computeStockBalances(params: {
  usableOnHand: number;
  heldQty?: number;
  supplierReturnCustody?: number;
  totalReservedAtLocation: number;
  taskOwnReservation: number;
  canAllocateFreeStock?: boolean;
  netIssuedToTask?: number;
  inTransitQty?: number;
}) {
  const usableOnHand = Math.max(0, params.usableOnHand);
  const heldQty = Math.max(0, params.heldQty ?? 0);
  const supplierReturnCustody = Math.max(0, params.supplierReturnCustody ?? 0);
  const reserved = Math.min(usableOnHand, Math.max(0, params.totalReservedAtLocation));
  const freeStock = Math.max(0, usableOnHand - reserved);
  const taskReservation = Math.min(reserved, Math.max(0, params.taskOwnReservation));
  const availableToTask =
    taskReservation + (params.canAllocateFreeStock !== false ? freeStock : 0);

  return {
    inStorePhysical: usableOnHand + heldQty,
    usableOnHand,
    heldQty,
    supplierReturnCustody,
    reserved,
    freeStock,
    availableToTask,
    netIssued: Math.max(0, params.netIssuedToTask ?? 0),
    inTransit: Math.max(0, params.inTransitQty ?? 0),
  };
}

// ============================================================================
// I05 / I09 / I10 / I11 / I12: ISSUE, RETURN & DIRECT ISSUE SIMULATION
// ============================================================================
export type IssueReturnState = {
  usableInStore: number;
  reservedForTask: number;
  totalReservedAtStore: number;
  heldInStore: number;
  netIssuedToTask: number;
  processedSubmissionKeys: string[];
};

export function applyInventoryMovement(
  state: IssueReturnState,
  action:
    | {
        type: 'issue';
        qty: number;
        submissionKey?: string;
        allowFreeAllocation?: boolean;
      }
    | {
        type: 'return_usable';
        qty: number;
        keepReserved: boolean;
        submissionKey?: string;
      }
    | {
        type: 'return_damaged';
        qty: number;
        submissionKey?: string;
      }
    | {
        type: 'direct_issue';
        qty: number;
        submissionKey?: string;
      },
): {
  ok: boolean;
  reused?: boolean;
  error?: string;
  nextState: IssueReturnState;
  freeForOtherWork: number;
} {
  const key = action.submissionKey?.trim();
  if (key && state.processedSubmissionKeys.includes(key)) {
    return {
      ok: true,
      reused: true,
      nextState: state,
      freeForOtherWork: Math.max(0, state.usableInStore - state.totalReservedAtStore),
    };
  }

  if (action.qty <= 0) {
    return {
      ok: false,
      error: 'Quantity must be greater than zero.',
      nextState: state,
      freeForOtherWork: Math.max(0, state.usableInStore - state.totalReservedAtStore),
    };
  }

  const nextKeys = key ? [...state.processedSubmissionKeys, key] : state.processedSubmissionKeys;

  if (action.type === 'direct_issue') {
    // I11: Receive & directly issue -> store usable unchanged, task net issued +qty
    const nextState: IssueReturnState = {
      ...state,
      netIssuedToTask: state.netIssuedToTask + action.qty,
      processedSubmissionKeys: nextKeys,
    };
    return {
      ok: true,
      nextState,
      freeForOtherWork: Math.max(0, nextState.usableInStore - nextState.totalReservedAtStore),
    };
  }

  if (action.type === 'issue') {
    const freeStock = Math.max(0, state.usableInStore - state.totalReservedAtStore);
    const eligible =
      state.reservedForTask + (action.allowFreeAllocation !== false ? freeStock : 0);
    if (action.qty > eligible || action.qty > state.usableInStore) {
      return {
        ok: false,
        error: `Insufficient eligible stock (${eligible} available, ${action.qty} requested).`,
        nextState: state,
        freeForOtherWork: freeStock,
      };
    }
    const consumedFromReservation = Math.min(state.reservedForTask, action.qty);
    const nextState: IssueReturnState = {
      ...state,
      usableInStore: state.usableInStore - action.qty,
      reservedForTask: state.reservedForTask - consumedFromReservation,
      totalReservedAtStore: state.totalReservedAtStore - consumedFromReservation,
      netIssuedToTask: state.netIssuedToTask + action.qty,
      processedSubmissionKeys: nextKeys,
    };
    return {
      ok: true,
      nextState,
      freeForOtherWork: Math.max(0, nextState.usableInStore - nextState.totalReservedAtStore),
    };
  }

  if (action.type === 'return_usable') {
    if (action.qty > state.netIssuedToTask) {
      return {
        ok: false,
        error: `Cannot return ${action.qty}; only ${state.netIssuedToTask} remains returnable.`,
        nextState: state,
        freeForOtherWork: Math.max(0, state.usableInStore - state.totalReservedAtStore),
      };
    }
    const restoreRes = action.keepReserved ? action.qty : 0;
    const nextState: IssueReturnState = {
      ...state,
      usableInStore: state.usableInStore + action.qty,
      reservedForTask: state.reservedForTask + restoreRes,
      totalReservedAtStore: state.totalReservedAtStore + restoreRes,
      netIssuedToTask: state.netIssuedToTask - action.qty,
      processedSubmissionKeys: nextKeys,
    };
    return {
      ok: true,
      nextState,
      freeForOtherWork: Math.max(0, nextState.usableInStore - nextState.totalReservedAtStore),
    };
  }

  // return_damaged (I12): leaves crew custody into hold, ZERO increase in usable stock
  if (action.qty > state.netIssuedToTask) {
    return {
      ok: false,
      error: `Cannot log damaged return of ${action.qty}; only ${state.netIssuedToTask} issued to crew.`,
      nextState: state,
      freeForOtherWork: Math.max(0, state.usableInStore - state.totalReservedAtStore),
    };
  }
  const nextState: IssueReturnState = {
    ...state,
    heldInStore: state.heldInStore + action.qty,
    processedSubmissionKeys: nextKeys,
  };
  return {
    ok: true,
    nextState,
    freeForOtherWork: Math.max(0, nextState.usableInStore - nextState.totalReservedAtStore),
  };
}

// ============================================================================
// I06 / I07 / I08 / I14: DEMAND, TIMING GAP & NO-DUPLICATE REQUEST CONTROLS
// ============================================================================
export function evaluateDemandAndSupply(params: {
  approvedDemandQty: number;
  netIssuedQty: number;
  allocatedUsableOnHand: number;
  confirmedInboundByNeedDate: number;
  unconfirmedInboundOpenOrders: number;
  openUnconvertedRequests?: number;
  purchasingIncrement?: number;
}) {
  const excessIssuedQty = Math.max(0, params.netIssuedQty - params.approvedDemandQty);
  const remainingNeed = Math.max(0, params.approvedDemandQty - params.netIssuedQty);

  // Timing gap = remainingNeed - (allocatedOnHand + confirmedInboundByNeedDate), floor 0
  const timingGap = Math.max(
    0,
    remainingNeed - (params.allocatedUsableOnHand + params.confirmedInboundByNeedDate),
  );

  // Proposed new request = remainingNeed - allocatedOnHand - ALL active inbound - unconverted requests
  const totalInboundOpen = params.confirmedInboundByNeedDate + params.unconfirmedInboundOpenOrders;
  const openRequests = params.openUnconvertedRequests ?? 0;
  const rawShortage = Math.max(
    0,
    remainingNeed - params.allocatedUsableOnHand - totalInboundOpen - openRequests,
  );
  const inc = params.purchasingIncrement && params.purchasingIncrement > 0 ? params.purchasingIncrement : 1;
  const proposedNewRequest = rawShortage > 0 ? Math.ceil(rawShortage / inc) * inc : 0;

  const coveredByNeedDate =
    params.netIssuedQty + params.allocatedUsableOnHand + params.confirmedInboundByNeedDate;

  return {
    remainingNeed,
    excessIssuedQty,
    coveredByNeedDate,
    timingGap,
    totalInboundOpen,
    uncoveredRequirement: rawShortage,
    proposedNewRequest,
    hasDeliveryRisk: timingGap > 0,
  };
}

// ============================================================================
// I13: INTER-SITE TRANSFER CONSERVATION & PARTIAL RECEIPT
// Invariant: Sent = accepted + held + inTransit + approvedLoss; company total constant.
// ============================================================================
export function evaluateTransferBalance(params: {
  sourceBeforeQty: number;
  destBeforeQty: number;
  sentQty: number;
  acceptedQty: number;
  heldAtDestQty?: number;
  approvedLossQty?: number;
}) {
  const heldAtDest = params.heldAtDestQty ?? 0;
  const approvedLoss = params.approvedLossQty ?? 0;
  const accounted = params.acceptedQty + heldAtDest + approvedLoss;
  if (params.sentQty <= 0 || params.sentQty > params.sourceBeforeQty) {
    return { valid: false as const, error: 'Dispatch quantity exceeds usable source balance.' };
  }
  if (accounted > params.sentQty) {
    return { valid: false as const, error: 'Accounted quantities exceed dispatched quantity.' };
  }

  const inTransitQty = params.sentQty - accounted;
  const sourceAfterDispatch = params.sourceBeforeQty - params.sentQty;
  const destAfterReceipt = params.destBeforeQty + params.acceptedQty;
  const companyTotalBefore = params.sourceBeforeQty + params.destBeforeQty;
  // Company total includes source usable + in transit + dest usable + dest held + approved loss tracked
  const companyAccountedAfter =
    sourceAfterDispatch + inTransitQty + destAfterReceipt + heldAtDest + approvedLoss;
  const conservationOk = Math.abs(companyTotalBefore - companyAccountedAfter) < 0.0001;

  return {
    valid: true as const,
    sourceAfterDispatch,
    destAfterReceipt,
    inTransitQty,
    heldAtDest,
    approvedLoss,
    companyTotalBefore,
    companyActiveTotalAfter: sourceAfterDispatch + inTransitQty + destAfterReceipt + heldAtDest,
    conservationOk,
    isReconciled: inTransitQty === 0,
  };
}

// ============================================================================
// I14 / I15: BLIND PHYSICAL COUNT & IMPACT PREVIEW
// Blank (null) = uncounted/incomplete; 0 = confirmed zero found.
// ============================================================================
export function evaluateBlindCount(params: {
  ledgerUsableAtCutoff: number;
  ledgerReservedAtCutoff: number;
  netIssuedAtCutoff: number;
  approvedDemandQty: number;
  confirmedInboundQty: number;
  unconfirmedInboundQty: number;
  physicalQty: number | null;
  recountQty?: number | null;
}) {
  const effectivePhysical =
    params.recountQty !== undefined && params.recountQty !== null
      ? params.recountQty
      : params.physicalQty;

  if (effectivePhysical === null || effectivePhysical === undefined) {
    return {
      isComplete: false as const,
      statusMessage: 'Blank count — line still requires a physical count.',
    };
  }
  if (effectivePhysical < 0) {
    return {
      isComplete: false as const,
      statusMessage: 'Physical count cannot be negative.',
    };
  }

  const variance = effectivePhysical - params.ledgerUsableAtCutoff;
  const beforeDemand = evaluateDemandAndSupply({
    approvedDemandQty: params.approvedDemandQty,
    netIssuedQty: params.netIssuedAtCutoff,
    allocatedUsableOnHand: params.ledgerReservedAtCutoff,
    confirmedInboundByNeedDate: params.confirmedInboundQty,
    unconfirmedInboundOpenOrders: params.unconfirmedInboundQty,
  });

  const usableAfter = effectivePhysical;
  const reservedAfter =
    variance < 0
      ? Math.max(0, Math.min(usableAfter, params.ledgerReservedAtCutoff + variance))
      : params.ledgerReservedAtCutoff;

  const afterDemand = evaluateDemandAndSupply({
    approvedDemandQty: params.approvedDemandQty,
    netIssuedQty: params.netIssuedAtCutoff,
    allocatedUsableOnHand: reservedAfter,
    confirmedInboundByNeedDate: params.confirmedInboundQty,
    unconfirmedInboundOpenOrders: params.unconfirmedInboundQty,
  });

  return {
    isComplete: true as const,
    effectivePhysical,
    variance,
    requiresAdjustment: Math.abs(variance) > 0.0001,
    before: {
      usableStock: params.ledgerUsableAtCutoff,
      reserved: params.ledgerReservedAtCutoff,
      netIssued: params.netIssuedAtCutoff,
      atRisk: beforeDemand.timingGap,
      uncoveredRequirement: beforeDemand.uncoveredRequirement,
    },
    after: {
      usableStock: usableAfter,
      reserved: reservedAfter,
      netIssued: params.netIssuedAtCutoff,
      atRisk: afterDemand.timingGap,
      uncoveredRequirement: afterDemand.uncoveredRequirement,
    },
  };
}

// ============================================================================
// I16: PACK CONVERSION, WHOLE UNIT, LOT/SHADE & OWNERSHIP VALIDATION
// ============================================================================
export function validateUnitAndLotCompatibility(params: {
  materialCode: string;
  issueUnit: string;
  requestedUnit: string;
  requestedQty: number;
  conversionVerified: boolean;
  requiresWholeUnit: boolean;
  requiresLotShade: boolean;
  expectedLotShade?: string;
  actualLotShade?: string;
  ownershipType?: InvOwnershipType;
  entitledProjectCode?: string;
  targetProjectCode?: string;
  hasClientTransferAuth?: boolean;
}): { ok: boolean; error?: string } {
  if (!params.conversionVerified) {
    return {
      ok: false,
      error: `Pack conversion for ${params.materialCode} is unverified. Authorized verification is required before issuing.`,
    };
  }
  if (
    params.requestedUnit.trim().toLowerCase() !== params.issueUnit.trim().toLowerCase()
  ) {
    return {
      ok: false,
      error: `Unsupported issue unit "${params.requestedUnit}" for ${params.materialCode}; expected verified unit "${params.issueUnit}" or controlled break-pack.`,
    };
  }
  if (params.requiresWholeUnit && !Number.isInteger(params.requestedQty)) {
    return {
      ok: false,
      error: `${params.materialCode} requires whole-unit quantities (received ${params.requestedQty}).`,
    };
  }
  if (params.requiresLotShade) {
    const actual = (params.actualLotShade ?? '').trim();
    const expected = (params.expectedLotShade ?? '').trim();
    if (!actual) {
      return {
        ok: false,
        error: `${params.materialCode} requires a verified lot/shade code.`,
      };
    }
    if (expected && actual.toLowerCase() !== expected.toLowerCase()) {
      return {
        ok: false,
        error: `Tile shade/lot mismatch: task requires "${expected}" but selected stock is "${actual}".`,
      };
    }
  }
  if (
    params.ownershipType === 'client_supplied' &&
    params.entitledProjectCode &&
    params.targetProjectCode &&
    params.entitledProjectCode !== params.targetProjectCode &&
    !params.hasClientTransferAuth
  ) {
    return {
      ok: false,
      error: `Client-supplied stock belongs to ${params.entitledProjectCode} and cannot move to ${params.targetProjectCode} without explicit authorization.`,
    };
  }
  return { ok: true };
}

// ============================================================================
// I17 / I18: TOOL CUSTODY & INSPECTION HOLD TRANSITIONS
// ============================================================================
export function evaluateToolTransition(params: {
  currentStatus: InvToolStatus;
  currentHolder: string;
  action: 'checkout' | 'return_good' | 'return_needs_inspection' | 'return_out_of_service' | 'clear_inspection';
  newHolder?: string;
  isAuthorizedReviewer?: boolean;
}): { ok: boolean; nextStatus?: InvToolStatus; error?: string } {
  if (params.action === 'checkout') {
    if (params.currentStatus === 'checked_out') {
      return {
        ok: false,
        error: `Tool is already checked out to ${params.currentHolder}. Only one active custodian is permitted.`,
      };
    }
    if (params.currentStatus !== 'available') {
      return {
        ok: false,
        error: `Tool is currently "${TOOL_STATUS_LABELS[params.currentStatus]}" and unavailable until cleared by a reviewer.`,
      };
    }
    if (!params.newHolder?.trim()) {
      return { ok: false, error: 'Named custodian is required for checkout.' };
    }
    return { ok: true, nextStatus: 'checked_out' };
  }

  if (params.action === 'return_good') {
    return { ok: true, nextStatus: 'available' };
  }
  if (params.action === 'return_needs_inspection') {
    return { ok: true, nextStatus: 'under_inspection' };
  }
  if (params.action === 'return_out_of_service') {
    return { ok: true, nextStatus: 'out_of_service' };
  }
  if (params.action === 'clear_inspection') {
    if (!params.isAuthorizedReviewer) {
      return { ok: false, error: 'Only an assigned reviewer (Admin) can clear an inspection hold.' };
    }
    return { ok: true, nextStatus: 'available' };
  }
  return { ok: false, error: 'Unknown tool transition.' };
}

export function isToolOverdue(tool: Pick<InvToolRow, 'status' | 'due_back_at'>, todayIso: string): boolean {
  return tool.status === 'checked_out' && Boolean(tool.due_back_at) && (tool.due_back_at as string) < todayIso;
}

// ============================================================================
// I19: PERMISSION & COST VISIBILITY GUARD
// A QR code identifies an item; it grants NO access outside user permissions.
// ============================================================================
export function canAccessInventoryResource(params: {
  isAuthenticated: boolean;
  isActiveUser: boolean;
  role: UserRole;
  allowedProjectCodes?: string[] | 'all';
  resourceProjectCode?: string;
  requestsCostOrPrivateReceipt?: boolean;
  canViewSensitiveDocs?: boolean;
}): { allowed: boolean; reason?: string } {
  if (!params.isAuthenticated || !params.isActiveUser) {
    return { allowed: false, reason: 'Authentication required. QR tags grant no public access.' };
  }
  if (
    params.allowedProjectCodes &&
    params.allowedProjectCodes !== 'all' &&
    params.resourceProjectCode &&
    !params.allowedProjectCodes.includes(params.resourceProjectCode)
  ) {
    return {
      allowed: false,
      reason: `Access denied: asset or stock belongs to restricted project ${params.resourceProjectCode}.`,
    };
  }
  if (params.requestsCostOrPrivateReceipt && params.role !== 'admin' && !params.canViewSensitiveDocs) {
    return {
      allowed: false,
      reason: 'Cost values and private finance receipts are restricted to authorized Finance/Admin users.',
    };
  }
  return { allowed: true };
}

// ============================================================================
// I20: PROJECT CLOSEOUT RECONCILIATION (ZERO CASH/PROGRESS SIDE-EFFECTS)
// ============================================================================
export function evaluateProjectCloseout(params: {
  projectCode: string;
  openReservationsCount: number;
  heldStockCount: number;
  inTransitTransfersCount: number;
  unreturnedToolsCount: number;
  remainingUsableLotsCount: number;
}) {
  const blockers: string[] = [];
  if (params.openReservationsCount > 0) {
    blockers.push(`${params.openReservationsCount} open stock reservation(s)`);
  }
  if (params.heldStockCount > 0) {
    blockers.push(`${params.heldStockCount} held or damaged stock balance(s)`);
  }
  if (params.inTransitTransfersCount > 0) {
    blockers.push(`${params.inTransitTransfersCount} pending in-transit transfer(s)`);
  }
  if (params.unreturnedToolsCount > 0) {
    blockers.push(`${params.unreturnedToolsCount} unreturned or held tool(s)`);
  }
  if (params.remainingUsableLotsCount > 0) {
    blockers.push(`${params.remainingUsableLotsCount} unused material lot(s) awaiting transfer/return/handover`);
  }

  return {
    projectCode: params.projectCode,
    readyForClearance: blockers.length === 0,
    blockers,
    // Invariant I20: Inventory closeout NEVER auto-posts cash or PM installation progress
    autoCashPostedCents: 0,
    autoPmProgressDeltaPct: 0,
    preservesTraceableHistory: true,
  };
}

// ============================================================================
// SILANG RESIDENCE & CARMONA PILOT FIXTURE (Matches Concepts 01–05)
// ============================================================================
export function buildSilangInventoryPilotFixture() {
  return {
    reportingDate: '2026-12-20',
    needDate: '2026-12-21',
    projectCode: 'PS-026',
    projectName: 'Silang Residence',
    zoneName: 'Ground floor',
    workCode: 'FIN-01',
    tiles: {
      materialCode: 'T-01',
      name: 'Floor tile',
      lotShade: 'Shade A',
      unit: 'box',
      approvedDemand: 28,
      openingUsable: 3,
      earlierConfirmedInbound: 5,
      poRef: 'PO-2026-0031',
      poOrdered: 20,
      poArrived: 16,
      poAccepted: 14,
      poRejected: 2,
      poUnconfirmedDue: 6,
      issuedToCrew: 10,
      returnedUsable: 2,
      // Resulting Concept 01 balances:
      expectedInStore: 9,
      expectedReserved: 9,
      expectedFree: 0,
      expectedNetIssued: 8,
      expectedTotalInbound: 11,
    },
    transferSample: {
      transferRef: 'TR-0036',
      fromName: 'Main Warehouse',
      toName: 'Carmona site',
      materialCode: 'A-01',
      unit: 'bag',
      beforeFrom: 40,
      beforeTo: 10,
      sent: 12,
      accepted: 10,
      inTransit: 2,
      companyTotal: 50,
    },
    toolsSample: [
      { assetTag: 'TL-0042', name: 'Laser level', holder: 'Site engineer', dueDate: '2026-12-19', status: 'checked_out' as InvToolStatus },
      { assetTag: 'TL-0043', name: 'Tile cutter', holder: 'Finish crew', dueDate: '2026-12-22', status: 'checked_out' as InvToolStatus },
      { assetTag: 'TL-0051', name: 'Mixer', holder: 'Site store', dueDate: null, status: 'available' as InvToolStatus },
      { assetTag: 'TL-0054', name: 'Work light', holder: 'Site store', dueDate: null, status: 'under_inspection' as InvToolStatus },
    ],
    countSample: {
      countRef: 'CT-0019',
      binCode: 'B-02',
      ledgerUsable: 9,
      ledgerReserved: 9,
      netIssued: 8,
      physicalCount: 8,
      variance: -1,
    },
  };
}
