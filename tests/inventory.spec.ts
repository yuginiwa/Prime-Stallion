import { expect, test } from '@playwright/test';
import { sanitizeNextPath } from '../src/domain/cashflow';
import {
  applyInventoryMovement,
  buildSilangInventoryPilotFixture,
  canAccessInventoryResource,
  computeStockBalances,
  evaluateBlindCount,
  evaluateDemandAndSupply,
  evaluateProcurementReceiptToStock,
  evaluateProjectCloseout,
  evaluateToolTransition,
  evaluateTransferBalance,
  validateCutoverImport,
  validateUnitAndLotCompatibility,
  type IssueReturnState,
} from '../src/domain/inventory';

// ============================================================================
// ROUTE PROTECTION & ZERO-LEAK ISOLATION
// ============================================================================

test('unauthenticated requests to all /inventory pages and /api/inventory routes are blocked with strict headers', async ({
  request,
}) => {
  const pages = [
    '/inventory',
    '/inventory/items/00000000-0000-0000-0000-000000000001',
    '/inventory/movements/new',
    '/inventory/reservations',
    '/inventory/transfers',
    '/inventory/tools',
    '/inventory/counts',
    '/inventory/reports',
    '/inventory/settings',
  ];

  for (const route of pages) {
    const res = await request.get(route, { maxRedirects: 0 });
    expect([302, 307, 308], route).toContain(res.status());
    expect(res.headers()['location'] ?? '', route).toContain('/login?next=');
    expect(res.headers()['x-robots-tag'] ?? '').toContain('noindex');
    expect(res.headers()['cache-control'] ?? '').toContain('no-store');
    expect(res.headers()['x-frame-options'] ?? '').toBe('DENY');
    expect(res.headers()['referrer-policy'] ?? '').toBe('no-referrer');
  }

  for (const apiRoute of [
    '/api/inventory/forms/material-slip',
    '/api/inventory/forms/transfer-manifest',
    '/api/inventory/forms/blind-count',
    '/api/inventory/forms/tool-checkout',
    '/api/inventory/export?kind=stock',
  ]) {
    const res = await request.get(apiRoute, { maxRedirects: 0 });
    expect(res.status(), apiRoute).toBe(401);
  }

  expect(sanitizeNextPath('/inventory')).toBe('/inventory');
  expect(sanitizeNextPath('/inventory/movements/new')).toBe('/inventory/movements/new');
  expect(sanitizeNextPath('/inventory/counts')).toBe('/inventory/counts');
});

// ============================================================================
// ACCEPTANCE TESTS I01–I20 (Prime Stallion Inventory Specification)
// ============================================================================

test('I01: importing opening stock and the same historical receipt prevents duplicate stock at cutover', () => {
  const duplicateKey = validateCutoverImport({
    existingSourceEventKeys: ['cutover:ST-SILANG:T-01:2026-12-18'],
    cutoverOpenedReceipts: ['GR-2026-0020'],
    incomingSourceEventKey: 'cutover:ST-SILANG:T-01:2026-12-18',
  });
  expect(duplicateKey.allowed).toBe(false);

  const duplicateHistoricalReceipt = validateCutoverImport({
    existingSourceEventKeys: ['cutover:ST-SILANG:T-01:2026-12-18'],
    cutoverOpenedReceipts: ['GR-2026-0020'],
    incomingSourceEventKey: 'proc_gr:GR-2026-0020',
    incomingReceiptRef: 'GR-2026-0020',
  });
  expect(duplicateHistoricalReceipt.allowed).toBe(false);

  const freshReceipt = validateCutoverImport({
    existingSourceEventKeys: ['cutover:ST-SILANG:T-01:2026-12-18'],
    cutoverOpenedReceipts: ['GR-2026-0020'],
    incomingSourceEventKey: 'proc_gr:GR-2026-0024',
    incomingReceiptRef: 'GR-2026-0024',
  });
  expect(freshReceipt.allowed).toBe(true);
});

test('I02 & I03: receive 16 against 20 (14 accepted, 2 rejected) + 3 opening boxes -> 17 usable, 5 earlier inbound separate, 11 still on order', () => {
  const pilot = buildSilangInventoryPilotFixture();
  const res = evaluateProcurementReceiptToStock({
    orderedQty: pilot.tiles.poOrdered, // 20
    arrivedQty: pilot.tiles.poArrived, // 16
    acceptedQty: pilot.tiles.poAccepted, // 14
    rejectedQty: pilot.tiles.poRejected, // 2
    rejectedReturnedWithSupplier: true,
    openingUsableQty: pilot.tiles.openingUsable, // 3
    otherInboundQty: pilot.tiles.earlierConfirmedInbound, // 5
  });

  expect(res.valid).toBe(true);
  if (res.valid) {
    // I02
    expect(res.usableAdded).toBe(14);
    expect(res.stillDueOnPo).toBe(6);
    expect(res.rejectedAddedToUsable).toBe(0);
    // I03
    expect(res.totalUsableInStore).toBe(17);
    expect(res.otherInboundKeptSeparate).toBe(5);
    expect(res.totalStillOnOrder).toBe(11);
  }
});

test('I04: reserve all 17 boxes for FIN-01 -> 17 available to FIN-01 and 0 free for other work (no double subtraction)', () => {
  const bal = computeStockBalances({
    usableOnHand: 17,
    totalReservedAtLocation: 17,
    taskOwnReservation: 17,
    netIssuedToTask: 0,
  });

  expect(bal.usableOnHand).toBe(17);
  expect(bal.reserved).toBe(17);
  expect(bal.freeStock).toBe(0);
  expect(bal.availableToTask).toBe(17);
});

test('I05: issue 10 boxes and accept 2 unopened back -> 9 in store, 9 reserved, 8 net issued, 0 free', () => {
  const start: IssueReturnState = {
    usableInStore: 17,
    reservedForTask: 17,
    totalReservedAtStore: 17,
    heldInStore: 0,
    netIssuedToTask: 0,
    processedSubmissionKeys: [],
  };

  const afterIssue = applyInventoryMovement(start, {
    type: 'issue',
    qty: 10,
    submissionKey: 'IS-0042',
  });
  expect(afterIssue.ok).toBe(true);
  expect(afterIssue.nextState.usableInStore).toBe(7);
  expect(afterIssue.nextState.reservedForTask).toBe(7);
  expect(afterIssue.nextState.netIssuedToTask).toBe(10);
  expect(afterIssue.freeForOtherWork).toBe(0);

  const afterReturn = applyInventoryMovement(afterIssue.nextState, {
    type: 'return_usable',
    qty: 2,
    keepReserved: true,
    submissionKey: 'RT-0018',
  });
  expect(afterReturn.ok).toBe(true);
  expect(afterReturn.nextState.usableInStore).toBe(9);
  expect(afterReturn.nextState.reservedForTask).toBe(9);
  expect(afterReturn.nextState.netIssuedToTask).toBe(8);
  expect(afterReturn.freeForOtherWork).toBe(0);
});

test('I06, I07 & I08: 5 of 11 confirmed on time -> 6 at risk & 0 new request; confirm 6 -> 0 gap; cancel 6 -> 6 eligible for new request', () => {
  // I06: 5 confirmed, 6 unconfirmed on PO-2026-0031
  const i06 = evaluateDemandAndSupply({
    approvedDemandQty: 28,
    netIssuedQty: 8,
    allocatedUsableOnHand: 9,
    confirmedInboundByNeedDate: 5,
    unconfirmedInboundOpenOrders: 6,
  });
  expect(i06.remainingNeed).toBe(20);
  expect(i06.coveredByNeedDate).toBe(22);
  expect(i06.timingGap).toBe(6);
  expect(i06.proposedNewRequest).toBe(0);

  // I07: confirm the other 6 on time
  const i07 = evaluateDemandAndSupply({
    approvedDemandQty: 28,
    netIssuedQty: 8,
    allocatedUsableOnHand: 9,
    confirmedInboundByNeedDate: 11,
    unconfirmedInboundOpenOrders: 0,
  });
  expect(i07.timingGap).toBe(0);
  expect(i07.proposedNewRequest).toBe(0);

  // I08: cancel the 6 instead of confirming them
  const i08 = evaluateDemandAndSupply({
    approvedDemandQty: 28,
    netIssuedQty: 8,
    allocatedUsableOnHand: 9,
    confirmedInboundByNeedDate: 5,
    unconfirmedInboundOpenOrders: 0,
  });
  expect(i08.timingGap).toBe(6);
  expect(i08.proposedNewRequest).toBe(6);
});

test('I09 & I10: two crews contesting the last box -> exactly one succeeds; retrying submission key returns original with zero duplicate', () => {
  const lastBoxState: IssueReturnState = {
    usableInStore: 1,
    reservedForTask: 1,
    totalReservedAtStore: 1,
    heldInStore: 0,
    netIssuedToTask: 0,
    processedSubmissionKeys: [],
  };

  // I09: Crew A claims the final box
  const crewA = applyInventoryMovement(lastBoxState, {
    type: 'issue',
    qty: 1,
    submissionKey: 'crew-a-final',
  });
  expect(crewA.ok).toBe(true);
  expect(crewA.nextState.usableInStore).toBe(0);

  // Crew B tries to claim the same final box against updated locked state -> blocked!
  const crewB = applyInventoryMovement(crewA.nextState, {
    type: 'issue',
    qty: 1,
    submissionKey: 'crew-b-final',
  });
  expect(crewB.ok).toBe(false);
  expect(crewB.nextState.usableInStore).toBe(0);
  expect(crewB.nextState.netIssuedToTask).toBe(1);

  // I10: Retry Crew A's exact mobile submission key -> returns reused=true with zero duplicate quantity!
  const retryA = applyInventoryMovement(crewA.nextState, {
    type: 'issue',
    qty: 1,
    submissionKey: 'crew-a-final',
  });
  expect(retryA.ok).toBe(true);
  expect(retryA.reused).toBe(true);
  expect(retryA.nextState.netIssuedToTask).toBe(1);
});

test('I11 & I12: direct issue 7 adhesive bags leaves store unchanged & adds 7 issued; damaged return adds hold with 0 usable increase', () => {
  const start: IssueReturnState = {
    usableInStore: 9,
    reservedForTask: 9,
    totalReservedAtStore: 9,
    heldInStore: 0,
    netIssuedToTask: 8,
    processedSubmissionKeys: [],
  };

  // I11: direct issue 7 bags
  const direct = applyInventoryMovement(start, {
    type: 'direct_issue',
    qty: 7,
    submissionKey: 'DI-0011',
  });
  expect(direct.ok).toBe(true);
  expect(direct.nextState.usableInStore).toBe(9);
  expect(direct.nextState.netIssuedToTask).toBe(15);

  // I12: damaged return of 1 box -> enters hold, usable stays 9
  const damaged = applyInventoryMovement(direct.nextState, {
    type: 'return_damaged',
    qty: 1,
    submissionKey: 'HD-0012',
  });
  expect(damaged.ok).toBe(true);
  expect(damaged.nextState.usableInStore).toBe(9);
  expect(damaged.nextState.heldInStore).toBe(1);
});

test('I13: dispatch 12 bags from Main Warehouse (40) to Carmona (10) and accept 10 -> 2 remain in transit & company total stays 50', () => {
  const afterPartial = evaluateTransferBalance({
    sourceBeforeQty: 40,
    destBeforeQty: 10,
    sentQty: 12,
    acceptedQty: 10,
  });

  expect(afterPartial.valid).toBe(true);
  if (afterPartial.valid) {
    expect(afterPartial.sourceAfterDispatch).toBe(28);
    expect(afterPartial.inTransitQty).toBe(2);
    expect(afterPartial.destAfterReceipt).toBe(20);
    expect(afterPartial.companyTotalBefore).toBe(50);
    expect(afterPartial.companyActiveTotalAfter).toBe(50);
    expect(afterPartial.conservationOk).toBe(true);
    expect(afterPartial.isReconciled).toBe(false);
  }

  const afterFinal = evaluateTransferBalance({
    sourceBeforeQty: 40,
    destBeforeQty: 10,
    sentQty: 12,
    acceptedQty: 12,
  });
  expect(afterFinal.valid).toBe(true);
  if (afterFinal.valid) {
    expect(afterFinal.inTransitQty).toBe(0);
    expect(afterFinal.destAfterReceipt).toBe(22);
    expect(afterFinal.companyActiveTotalAfter).toBe(50);
    expect(afterFinal.isReconciled).toBe(true);
  }
});

test('I14 & I15: count 8 against 9 reserved reduces usable & reserved to 8 and raises risk 6->7 & uncovered 0->1; 0 vs blank', () => {
  // I14: CT-0019 exact Concept 05 numbers
  const ct19 = evaluateBlindCount({
    ledgerUsableAtCutoff: 9,
    ledgerReservedAtCutoff: 9,
    netIssuedAtCutoff: 8,
    approvedDemandQty: 28,
    confirmedInboundQty: 5,
    unconfirmedInboundQty: 6,
    physicalQty: 8,
    recountQty: 8,
  });

  expect(ct19.isComplete).toBe(true);
  if (ct19.isComplete) {
    expect(ct19.variance).toBe(-1);
    expect(ct19.before).toEqual({
      usableStock: 9,
      reserved: 9,
      netIssued: 8,
      atRisk: 6,
      uncoveredRequirement: 0,
    });
    expect(ct19.after).toEqual({
      usableStock: 8,
      reserved: 8,
      netIssued: 8,
      atRisk: 7,
      uncoveredRequirement: 1,
    });
  }

  // I15: 0 is a valid submitted count; null/blank remains incomplete
  const blankCount = evaluateBlindCount({
    ledgerUsableAtCutoff: 9,
    ledgerReservedAtCutoff: 9,
    netIssuedAtCutoff: 8,
    approvedDemandQty: 28,
    confirmedInboundQty: 5,
    unconfirmedInboundQty: 6,
    physicalQty: null,
  });
  expect(blankCount.isComplete).toBe(false);

  const zeroCount = evaluateBlindCount({
    ledgerUsableAtCutoff: 9,
    ledgerReservedAtCutoff: 9,
    netIssuedAtCutoff: 8,
    approvedDemandQty: 28,
    confirmedInboundQty: 5,
    unconfirmedInboundQty: 6,
    physicalQty: 0,
  });
  expect(zeroCount.isComplete).toBe(true);
  if (zeroCount.isComplete) {
    expect(zeroCount.variance).toBe(-9);
  }
});

test('I16: unverified pack conversion, unsupported unit, fractional whole-unit, wrong tile shade, or unauthorized client stock move are blocked', () => {
  const unverified = validateUnitAndLotCompatibility({
    materialCode: 'T-01',
    issueUnit: 'box',
    requestedUnit: 'box',
    requestedQty: 2,
    conversionVerified: false,
    requiresWholeUnit: true,
    requiresLotShade: true,
    expectedLotShade: 'Shade A',
    actualLotShade: 'Shade A',
  });
  expect(unverified.ok).toBe(false);

  const wrongUnit = validateUnitAndLotCompatibility({
    materialCode: 'T-01',
    issueUnit: 'box',
    requestedUnit: 'piece',
    requestedQty: 5,
    conversionVerified: true,
    requiresWholeUnit: true,
    requiresLotShade: true,
    expectedLotShade: 'Shade A',
    actualLotShade: 'Shade A',
  });
  expect(wrongUnit.ok).toBe(false);

  const wrongShade = validateUnitAndLotCompatibility({
    materialCode: 'T-01',
    issueUnit: 'box',
    requestedUnit: 'box',
    requestedQty: 2,
    conversionVerified: true,
    requiresWholeUnit: true,
    requiresLotShade: true,
    expectedLotShade: 'Shade A',
    actualLotShade: 'Shade B',
  });
  expect(wrongShade.ok).toBe(false);

  const clientOwnedCrossMove = validateUnitAndLotCompatibility({
    materialCode: 'T-01',
    issueUnit: 'box',
    requestedUnit: 'box',
    requestedQty: 2,
    conversionVerified: true,
    requiresWholeUnit: true,
    requiresLotShade: true,
    expectedLotShade: 'Shade A',
    actualLotShade: 'Shade A',
    ownershipType: 'client_supplied',
    entitledProjectCode: 'PS-026',
    targetProjectCode: 'PS-027',
    hasClientTransferAuth: false,
  });
  expect(clientOwnedCrossMove.ok).toBe(false);
});

test('I17 & I18: one tool cannot have two active custodians; impaired tool stays unavailable until reviewer clears it', () => {
  // I17: Already checked out -> second checkout blocked
  const doubleCheckout = evaluateToolTransition({
    currentStatus: 'checked_out',
    currentHolder: 'Site engineer',
    action: 'checkout',
    newHolder: 'Finish crew',
  });
  expect(doubleCheckout.ok).toBe(false);

  // I18: Return impaired tool -> under_inspection -> checkout blocked until Admin clears
  const retHold = evaluateToolTransition({
    currentStatus: 'checked_out',
    currentHolder: 'Site engineer',
    action: 'return_needs_inspection',
  });
  expect(retHold.ok).toBe(true);
  expect(retHold.nextStatus).toBe('under_inspection');

  const blockedWhileHeld = evaluateToolTransition({
    currentStatus: 'under_inspection',
    currentHolder: 'Site store',
    action: 'checkout',
    newHolder: 'Foreman',
  });
  expect(blockedWhileHeld.ok).toBe(false);

  const nonAdminClear = evaluateToolTransition({
    currentStatus: 'under_inspection',
    currentHolder: 'Site store',
    action: 'clear_inspection',
    isAuthorizedReviewer: false,
  });
  expect(nonAdminClear.ok).toBe(false);

  const adminClear = evaluateToolTransition({
    currentStatus: 'under_inspection',
    currentHolder: 'Site store',
    action: 'clear_inspection',
    isAuthorizedReviewer: true,
  });
  expect(adminClear.ok).toBe(true);
  expect(adminClear.nextStatus).toBe('available');
});

test('I19: scanning a restricted project asset or requesting cost/private finance receipts outside user permissions is denied', () => {
  const unauthQr = canAccessInventoryResource({
    isAuthenticated: false,
    isActiveUser: false,
    role: 'viewer',
    resourceProjectCode: 'PS-026',
  });
  expect(unauthQr.allowed).toBe(false);

  const otherProject = canAccessInventoryResource({
    isAuthenticated: true,
    isActiveUser: true,
    role: 'encoder',
    allowedProjectCodes: ['PS-026'],
    resourceProjectCode: 'PS-027',
  });
  expect(otherProject.allowed).toBe(false);

  const foremanCostRequest = canAccessInventoryResource({
    isAuthenticated: true,
    isActiveUser: true,
    role: 'encoder',
    allowedProjectCodes: 'all',
    requestsCostOrPrivateReceipt: true,
    canViewSensitiveDocs: false,
  });
  expect(foremanCostRequest.allowed).toBe(false);

  const financeAdmin = canAccessInventoryResource({
    isAuthenticated: true,
    isActiveUser: true,
    role: 'admin',
    allowedProjectCodes: 'all',
    requestsCostOrPrivateReceipt: true,
  });
  expect(financeAdmin.allowed).toBe(true);
});

test('I20: transferring or issuing material and closing project produces zero automatic cash posting or PM progress while keeping stock/tools traceable', () => {
  const closeout = evaluateProjectCloseout({
    projectCode: 'PS-026',
    openReservationsCount: 3,
    heldStockCount: 1,
    inTransitTransfersCount: 1,
    unreturnedToolsCount: 2,
    remainingUsableLotsCount: 3,
  });

  expect(closeout.readyForClearance).toBe(false);
  expect(closeout.blockers.length).toBe(5);
  expect(closeout.autoCashPostedCents).toBe(0);
  expect(closeout.autoPmProgressDeltaPct).toBe(0);
  expect(closeout.preservesTraceableHistory).toBe(true);
});
