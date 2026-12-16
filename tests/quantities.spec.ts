import { test, expect } from '@playwright/test';
import {
  buildClientSafeBoqExport,
  buildSilangFloorFinishPilotFixture,
  canAccessQuantitySet,
  compareQuantityRevisions,
  computeSupplyNetting,
  determineScopeChangeRouting,
  evaluateMeasurementInput,
  evaluateQuantityRevision,
  findDuplicateMeasurements,
  type QtyItemResourceRow,
  type QtyWorkItemRow,
} from '../src/domain/quantities';

// ============================================================================
// ROUTE PROTECTION & HARDENED HEADERS (Private /quantities & /api/quantities)
// ============================================================================

test('unauthenticated requests to /quantities/* and /api/quantities/* are blocked with hardened headers', async ({
  page,
  request,
}) => {
  const sampleUuid = '00000000-0000-0000-0000-000000000000';
  for (const route of [
    '/quantities',
    '/quantities/new',
    '/quantities/library',
    `/quantities/${sampleUuid}`,
    `/quantities/${sampleUuid}/takeoff`,
    `/quantities/${sampleUuid}/boq`,
    `/quantities/${sampleUuid}/bom`,
    `/quantities/${sampleUuid}/requests`,
    `/quantities/${sampleUuid}/review`,
  ]) {
    const res = await request.get(route, { maxRedirects: 0 });
    expect([302, 307, 308], route).toContain(res.status());
    expect(res.headers()['location'] ?? '', route).toContain('/login?next=');
    expect(res.headers()['x-robots-tag'] ?? '').toContain('noindex');
    expect(res.headers()['cache-control'] ?? '').toContain('no-store');
    expect(res.headers()['x-frame-options'] ?? '').toBe('DENY');
    expect(res.headers()['referrer-policy'] ?? '').toBe('no-referrer');
  }

  const exportRes = await request.get(
    `/api/quantities/${sampleUuid}/export?type=client_boq_pdf`,
    { maxRedirects: 0 },
  );
  expect(exportRes.status()).toBe(401);

  const fileRes = await request.get(`/api/quantities/files/${sampleUuid}`, { maxRedirects: 0 });
  expect(fileRes.status()).toBe(401);

  await page.goto('/quantities');
  await expect(page).toHaveURL(/\/login\?next=%2Fquantities$/);
});

// ============================================================================
// ACCEPTANCE TESTS B01–B20 (Prime Stallion BOQ & BOM Generator Specification)
// ============================================================================

test('B01–B05: Silang Floor Finishes pilot matches Concepts 01–04 to the exact centavo and B01 prevents invented BOMs', () => {
  const pilot = buildSilangFloorFinishPilotFixture();

  // B01: Preliminary area / selling rate only -> ZERO invented BOM materials
  const prelimItem: QtyWorkItemRow = {
    ...pilot.workItem,
    pricing_mode: 'preliminary_rate',
    preliminary_area_qty: 100,
    selling_rate_cents: 33_000_00,
  };
  const b01 = evaluateQuantityRevision({
    workItems: [prelimItem],
    measurements: [],
    resources: pilot.resources,
    todayIso: '2026-12-16',
  });
  expect(b01.bomGroups).toHaveLength(0);
  expect(b01.totalMaterialCostCents).toBe(0);
  expect(b01.totalSellingAmountCents).toBe(3_300_000_00);
  expect(b01.workItems[0].isPreliminaryOnly).toBe(true);

  // B02: Two sample rooms -> 24 m² + 12 m² = 36.00 m² installed area
  const livingCalc = evaluateMeasurementInput({ mode: 'rect_area', lengthM: 6, widthM: 4 });
  const diningCalc = evaluateMeasurementInput({ mode: 'rect_area', lengthM: 4, widthM: 3 });
  expect(livingCalc.netQty).toBe(24);
  expect(diningCalc.netQty).toBe(12);

  // Negative net rejected & duplicate same-trade surface flagged
  expect(
    evaluateMeasurementInput({ mode: 'rect_area', lengthM: 2, widthM: 2, deductionQty: 5 }).valid,
  ).toBe(false);
  expect(
    findDuplicateMeasurements([
      { id: '1', location_name: 'Living area', element_name: 'Floor', trade: 'Floor Finishes' },
      { id: '2', location_name: 'Living area', element_name: 'Floor', trade: 'Floor Finishes' },
      { id: '3', location_name: 'Living area', element_name: 'Floor', trade: 'Waterproofing' },
    ]),
  ).toHaveLength(1);

  // B03 & B04: Full Silang FIN-01 evaluation
  const r01 = evaluateQuantityRevision({
    workItems: [pilot.workItem],
    measurements: pilot.measurements,
    resources: pilot.resources,
    todayIso: '2026-12-16',
  });

  expect(r01.canRelease).toBe(true);
  expect(r01.workItems[0].installedQty).toBe(36); // BOQ stays 36.00 m²!

  const tile = r01.bomGroups.find((b) => b.materialCode === 'T-01')!;
  const adhesive = r01.bomGroups.find((b) => b.materialCode === 'A-01')!;
  const grout = r01.bomGroups.find((b) => b.materialCode === 'G-01')!;

  // B03: Tile T-01 exact math
  expect(tile.netSurfaceOrBaseDemand).toBe(36);
  expect(tile.wasteAllowanceQty).toBe(3.6);
  expect(tile.adjustedDemand).toBe(39.6);
  expect(tile.rawPacksExact).toBe(27.5);
  expect(tile.fullNeedPacks).toBe(28);
  expect(tile.coveredDemandByPacks).toBe(40.32);
  expect(tile.packagingSurplusDemand).toBe(0.72); // separate from 3.60 m² cutting allowance!
  expect(tile.totalMaterialCostCents).toBe(2_688_000); // ₱26,880

  expect(adhesive.fullNeedPacks).toBe(9);
  expect(adhesive.totalMaterialCostCents).toBe(288_000); // ₱2,880
  expect(grout.fullNeedPacks).toBe(4);
  expect(grout.totalMaterialCostCents).toBe(72_000); // ₱720

  // B04: Cost build-up & Selling price exact math
  expect(r01.totalMaterialCostCents).toBe(3_048_000); // ₱30,480
  expect(r01.totalLaborCostCents).toBe(1_260_000); // ₱12,600
  expect(r01.totalEquipmentCostCents).toBe(120_000); // ₱1,200
  expect(r01.totalDirectCostCents).toBe(4_428_000); // ₱44,280 (₱1,230/m²)
  expect(r01.workItems[0].directUnitCostCents).toBe(123_000);
  expect(r01.totalSellingAmountCents).toBe(5_400_000); // ₱54,000
  expect(r01.internalSpreadCents).toBe(972_000); // ₱9,720

  // B05: Sample stock & on-time inbound netting -> 20 boxes, 7 bags, 4 packs for ₱22,160
  const netB05 = computeSupplyNetting({
    bomGroups: r01.bomGroups,
    snapshots: pilot.snapshots,
    needDateIso: '2026-12-21',
  });
  expect(netB05.fullMaterialCostCents).toBe(3_048_000); // ₱30,480
  expect(netB05.supplyCoveredCents).toBe(832_000); // ₱8,320
  expect(netB05.newPurchaseNeedCents).toBe(2_216_000); // ₱22,160
  expect(netB05.timingGaps).toHaveLength(0);
  expect(netB05.lines.find((l) => l.materialCode === 'T-01')?.requestPacks).toBe(20);
  expect(netB05.lines.find((l) => l.materialCode === 'A-01')?.requestPacks).toBe(7);
  expect(netB05.lines.find((l) => l.materialCode === 'G-01')?.requestPacks).toBe(4);
});

test('B06, B07 & B15: late inbound timing gap, batch-aware multi-room rounding, and inbound-to-stock transfer without double count', () => {
  const pilot = buildSilangFloorFinishPilotFixture();
  const r01 = evaluateQuantityRevision({
    workItems: [pilot.workItem],
    measurements: pilot.measurements,
    resources: pilot.resources,
    todayIso: '2026-12-16',
  });

  // B06: Move 5 inbound tile boxes past needDate (2026-12-21 -> 2026-12-26)
  const lateSnaps = pilot.snapshots.map((s) =>
    s.material_code === 'T-01' ? { ...s, inbound_expected_date: '2026-12-26' } : s,
  );
  const netB06 = computeSupplyNetting({
    bomGroups: r01.bomGroups,
    snapshots: lateSnaps,
    needDateIso: '2026-12-21',
  });
  const tileGap = netB06.lines.find((l) => l.materialCode === 'T-01')!;
  expect(tileGap.onTimeInboundPacks).toBe(0);
  expect(tileGap.lateInboundPacks).toBe(5);
  expect(tileGap.timingGapPacks).toBe(5);
  expect(tileGap.requestPacks).toBe(25);
  expect(netB06.timingGaps).toHaveLength(1);

  // B15: Convert 5 inbound boxes to accepted available stock (stock 3 -> 8, inbound 5 -> 0) -> zero change in net shortage!
  const receivedSnaps = pilot.snapshots.map((s) =>
    s.material_code === 'T-01'
      ? { ...s, available_stock_packs: 8, confirmed_inbound_packs: 0 }
      : s,
  );
  const netB15 = computeSupplyNetting({
    bomGroups: r01.bomGroups,
    snapshots: receivedSnaps,
    needDateIso: '2026-12-21',
  });
  expect(netB15.lines.find((l) => l.materialCode === 'T-01')?.requestPacks).toBe(20);
  expect(netB15.newPurchaseNeedCents).toBe(2_216_000);

  // B07: Three compatible 0.60-box requirements -> 2 boxes combined; batch isolated -> 3 boxes!
  const threeItems: QtyWorkItemRow[] = [1, 2, 3].map((n) => ({
    ...pilot.workItem,
    id: `wi-${n}`,
    work_code: `RM-0${n}`,
  }));
  const threeMeas = threeItems.map((wi, idx) => ({
    ...pilot.measurements[0],
    id: `m-${idx}`,
    work_item_id: wi.id,
    location_name: `Room ${idx + 1}`,
    length_m: 0.864,
    width_m: 1,
    net_qty: 0.864, // 0.864 / 1.44 = 0.60 box!
  }));

  const sharedRes: QtyItemResourceRow[] = threeItems.map((wi, idx) => ({
    ...pilot.resources[0],
    id: `r-shared-${idx}`,
    work_item_id: wi.id,
    waste_pct: 0,
    batch_group: `batch-${idx}`,
    requires_batch_isolation: false,
  }));
  const b07Shared = evaluateQuantityRevision({
    workItems: threeItems,
    measurements: threeMeas,
    resources: sharedRes,
    todayIso: '2026-12-16',
  });
  expect(b07Shared.bomGroups).toHaveLength(1);
  expect(b07Shared.bomGroups[0].fullNeedPacks).toBe(2); // ceil(3 * 0.60 = 1.80) = 2 boxes!
  // Reconciled centavo allocation across 3 work items sums identically to 2 boxes (₱1,920)
  expect(b07Shared.totalMaterialCostCents).toBe(192_000);
  const allocatedSum = b07Shared.workItems.reduce((s, w) => s + w.materialCostCents, 0);
  expect(allocatedSum).toBe(192_000);

  const isolatedRes = sharedRes.map((r) => ({ ...r, requires_batch_isolation: true }));
  const b07Isolated = evaluateQuantityRevision({
    workItems: threeItems,
    measurements: threeMeas,
    resources: isolatedRes,
    todayIso: '2026-12-16',
  });
  expect(b07Isolated.bomGroups).toHaveLength(3);
  const isolatedPacks = b07Isolated.bomGroups.reduce((s, g) => s + g.fullNeedPacks, 0);
  expect(isolatedPacks).toBe(3); // 1 + 1 + 1 = 3 boxes!
});

test('B08–B12: duplicate waste block, zero pack block, double-deduction block, subcontract exclusion, and expired price review', () => {
  const pilot = buildSilangFloorFinishPilotFixture();

  // B08: Waste % rejected when consumption factor already includes waste
  const b08 = evaluateQuantityRevision({
    workItems: [pilot.workItem],
    measurements: pilot.measurements,
    resources: pilot.resources.map((r) =>
      r.material_code === 'T-01' ? { ...r, waste_included_in_consumption: true, waste_pct: 10 } : r,
    ),
    todayIso: '2026-12-16',
  });
  expect(b08.canRelease).toBe(false);
  expect(b08.releaseBlockers.some((b) => /B08/i.test(b))).toBe(true);

  // B09: Zero pack conversion blocks release
  const b09 = evaluateQuantityRevision({
    workItems: [pilot.workItem],
    measurements: pilot.measurements,
    resources: pilot.resources.map((r) =>
      r.material_code === 'T-01' ? { ...r, pack_content: 0 } : r,
    ),
    todayIso: '2026-12-16',
  });
  expect(b09.canRelease).toBe(false);
  expect(b09.releaseBlockers.some((b) => /B09/i.test(b))).toBe(true);

  // B10: Gate opening already excluded from fence run -> blocks second deduction!
  const b10 = evaluateMeasurementInput({
    mode: 'direct',
    lengthM: 0,
    widthM: 0,
    directQty: 30,
    deductionQty: 4.6,
    parentMeasurementNotes: 'Fence run measured net; gate openings already excluded.',
  });
  expect(b10.valid).toBe(false);
  expect(b10.doubleDeductionBlocked).toBe(true);

  // B11: Supply-and-install subcontract disables separate materials & labor rollup
  const b11 = evaluateQuantityRevision({
    workItems: [
      {
        ...pilot.workItem,
        pricing_mode: 'supply_install_subcontract',
        subcontract_rate_cents: 120_000, // ₱1,200/m² all-in
      },
    ],
    measurements: pilot.measurements,
    resources: pilot.resources,
    todayIso: '2026-12-16',
  });
  expect(b11.bomGroups).toHaveLength(0);
  expect(b11.totalMaterialCostCents).toBe(0);
  expect(b11.totalLaborCostCents).toBe(0);
  expect(b11.totalSubcontractCostCents).toBe(4_320_000); // 36 * ₱1,200
  expect(b11.totalDirectCostCents).toBe(4_320_000);

  // B12: Expired material rate flags review on new revision
  const b12 = evaluateQuantityRevision({
    workItems: [pilot.workItem],
    measurements: pilot.measurements,
    resources: pilot.resources.map((r) =>
      r.material_code === 'T-01' ? { ...r, price_expires_on: '2026-12-01' } : r,
    ),
    todayIso: '2026-12-16',
  });
  expect(b12.canRelease).toBe(false);
  expect(b12.bomGroups.find((g) => g.materialCode === 'T-01')?.priceExpired).toBe(true);
});

test('B13, B14, B16–B20: R02 revision diff (₱47,220 direct / ₱2,240 incremental), client allowlist, parent overlap guard & post-contract routing', () => {
  const pilot = buildSilangFloorFinishPilotFixture();
  const r01 = evaluateQuantityRevision({
    workItems: [pilot.workItem],
    measurements: pilot.measurements,
    resources: pilot.resources,
    todayIso: '2026-12-16',
  });

  // B13: Dining area revised to 4.00 × 3.50 = 14.00 m² (Total 38.00 m²)
  const r02Meas = pilot.measurements.map((m) =>
    m.id === 'm-dining' ? { ...m, width_m: 3.5, net_qty: 14 } : m,
  );
  const r02 = evaluateQuantityRevision({
    workItems: [pilot.workItem],
    measurements: r02Meas,
    resources: pilot.resources,
    todayIso: '2026-12-16',
  });

  expect(r02.workItems[0].installedQty).toBe(38);
  expect(r02.bomGroups.find((g) => g.materialCode === 'T-01')?.fullNeedPacks).toBe(30);
  expect(r02.bomGroups.find((g) => g.materialCode === 'A-01')?.fullNeedPacks).toBe(10);
  expect(r02.bomGroups.find((g) => g.materialCode === 'G-01')?.fullNeedPacks).toBe(4);
  expect(r02.totalDirectCostCents).toBe(4_722_000); // ₱47,220
  expect(r02.totalSellingAmountCents).toBe(5_700_000); // ₱57,000

  // B14: R01 -> R02 diff: +2 boxes + +1 bag = ₱2,240 materials, +₱700 labor, +₱2,940 direct, +₱3,000 selling
  const diff = compareQuantityRevisions(r01, r02);
  expect(diff.deltaDirectCostCents).toBe(294_000); // +₱2,940
  expect(diff.deltaMaterialCostCents).toBe(224_000); // +₱2,240
  expect(diff.deltaLaborCostCents).toBe(70_000); // +₱700
  expect(diff.deltaSellingAmountCents).toBe(300_000); // +₱3,000
  expect(diff.incrementalUncoveredMaterialCents).toBe(224_000); // ₱2,240

  // B16: Stale snapshot blocks automatic request creation
  const staleNet = computeSupplyNetting({
    bomGroups: r01.bomGroups,
    snapshots: pilot.snapshots.map((s) => ({ ...s, snapshot_is_stale: true })),
    needDateIso: '2026-12-21',
  });
  expect(staleNet.stockCheckRequired).toBe(true);

  // B17: Client-safe BOQ allowlist strips all internal costs, supplier quotes & margins; restricted access enforced
  const clientExport = buildClientSafeBoqExport({
    qtySet: {
      ref_no: 'PS-026-QTY-001',
      project_name: 'Silang Residence',
      project_code: 'PS-026',
      location_zone: 'Ground floor',
    },
    revisionNo: 1,
    evaluation: r01,
    issuedDateIso: '2026-12-16',
  });
  const json = JSON.stringify(clientExport);
  expect(json).toContain('FIN-01');
  expect(json).toContain('5400000'); // ₱54,000 selling
  expect(json).not.toContain('INTERNAL_COST_NOTES');
  expect(json).not.toContain('4428000'); // direct cost never leaked!
  expect(json).not.toContain('972000'); // internal margin spread never leaked!
  expect(json).not.toContain('Sample Tile Depot');

  expect(
    canAccessQuantitySet('encoder', 'outsider', {
      owner_id: 'owner-1',
      created_by: 'owner-1',
      is_restricted: true,
    }),
  ).toBe(false);
  expect(
    canAccessQuantitySet('admin', 'admin-1', {
      owner_id: 'owner-1',
      created_by: 'owner-1',
      is_restricted: true,
    }),
  ).toBe(true);

  // B19: Finish already included in house package -> internal comparison only, adds ₱0 to quotation total!
  const b19 = evaluateQuantityRevision({
    workItems: [{ ...pilot.workItem, is_included_in_parent_package: true }],
    measurements: pilot.measurements,
    resources: pilot.resources,
    todayIso: '2026-12-16',
  });
  expect(b19.workItems[0].isComparisonOnly).toBe(true);
  expect(b19.totalSellingAmountCents).toBe(5_400_000);
  expect(b19.addableQuoteSellingCents).toBe(0);

  // B20: Post-contract approved change routes to Change Order approval, preserving original!
  expect(
    determineScopeChangeRouting({
      isPreContract: false,
      previousStatus: 'released',
      deltaSellingCents: 300_000,
    }),
  ).toMatchObject({
    requiresNewRevision: true,
    targetChannel: 'change_order_approval',
  });
  expect(
    determineScopeChangeRouting({
      isPreContract: true,
      previousStatus: 'approved',
      deltaSellingCents: 300_000,
    }),
  ).toMatchObject({
    requiresNewRevision: true,
    targetChannel: 'quotation_revision',
  });
});
