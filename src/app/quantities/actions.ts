'use server';

import { revalidatePath } from 'next/cache';
import {
  ALLOWED_RECEIPT_MIMES,
  MAX_RECEIPT_BYTES,
  addDaysIso,
  parsePhpToCents,
} from '@/domain/cashflow';
import {
  buildSilangFloorFinishPilotFixture,
  computeSupplyNetting,
  evaluateMeasurementInput,
  evaluateQuantityRevision,
  type QtyItemResourceRow,
  type QtyMeasurementMode,
  type QtyMeasurementRow,
  type QtyPricingMode,
  type QtyPurpose,
  type QtyRevisionStatus,
  type QtySellingMethod,
  type QtySourceBasis,
  type QtySupplySnapshotRow,
  type QtyWorkItemRow,
  type QtyWorkTemplateRow,
} from '@/domain/quantities';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type QtyActionResult = {
  ok: boolean;
  message: string;
  qtySetId?: string;
  requestRef?: string;
  quarantinedErrors?: string[];
};

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function num(raw: FormDataEntryValue | null, fallback = 0): number {
  const parsed = Number.parseFloat(String(raw ?? '').replaceAll(',', '').trim());
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Create a new BOQ & BOM Quantity Set from Pilot Sample, Template, Linked Project/Quote/Estimate, or CSV Import.
 */
export async function createQuantitySetAction(
  _prev: QtyActionResult,
  formData: FormData,
): Promise<QtyActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/quantities/new',
  });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const sourceMode = String(formData.get('source_mode') ?? 'pilot_silang');
  const title = String(formData.get('title') ?? '').trim();
  const projectName = String(formData.get('project_name') ?? '').trim();
  const projectCode = String(formData.get('project_code') ?? '').trim().toUpperCase();
  const locationZone = String(formData.get('location_zone') ?? 'Ground floor').trim();
  const purpose = String(formData.get('purpose') ?? 'material_planning') as QtyPurpose;
  const isPreContract = formData.get('is_pre_contract') === 'true';
  const isRestricted = formData.get('is_restricted') === 'true';
  const needDate = String(formData.get('need_date') ?? '').trim() || addDaysIso(getManilaTodayIso(), 5);
  const deliveryLocation = String(formData.get('delivery_location') ?? '').trim();
  const cfProjectId = String(formData.get('cf_project_id') ?? '').trim() || null;
  const pmProjectId = String(formData.get('pm_project_id') ?? '').trim() || null;
  const sourceQuotationId = String(formData.get('source_quotation_id') ?? '').trim() || null;
  const sourceEstimateId = String(formData.get('source_estimate_id') ?? '').trim() || null;
  const leadRef = String(formData.get('lead_ref') ?? '').trim();
  const templateCode = String(formData.get('template_code') ?? 'TMPL-FIN-TILE').trim();
  const csvImportText = String(formData.get('csv_import_text') ?? '').trim();

  const resolvedTitle =
    title || (sourceMode === 'pilot_silang' ? 'Floor finishes — Silang Residence' : '');
  const resolvedProjectName =
    projectName || (sourceMode === 'pilot_silang' ? 'Silang Residence' : resolvedTitle);
  const resolvedCode =
    projectCode || (sourceMode === 'pilot_silang' ? 'PS-026' : 'PS-QTY');

  if (resolvedTitle.length < 2) {
    return { ok: false, message: 'Enter a clear title for this BOQ & BOM package.' };
  }

  const suffix = String(Math.floor(100 + Math.random() * 899));
  const refNo = `${resolvedCode}-QTY-${suffix}`;

  const { data: setRow, error: setErr } = await supabase
    .from('qty_sets')
    .insert({
      ref_no: refNo,
      title: resolvedTitle,
      project_name: resolvedProjectName,
      project_code: resolvedCode,
      location_zone: locationZone,
      cf_project_id: cfProjectId && /^[0-9a-f-]{36}$/i.test(cfProjectId) ? cfProjectId : null,
      pm_project_id: pmProjectId && /^[0-9a-f-]{36}$/i.test(pmProjectId) ? pmProjectId : null,
      source_quotation_id:
        sourceQuotationId && /^[0-9a-f-]{36}$/i.test(sourceQuotationId) ? sourceQuotationId : null,
      source_estimate_id:
        sourceEstimateId && /^[0-9a-f-]{36}$/i.test(sourceEstimateId) ? sourceEstimateId : null,
      lead_ref: leadRef,
      purpose,
      is_pre_contract: isPreContract,
      is_restricted: isRestricted,
      current_rev_no: 1,
      latest_status: 'draft',
      owner_id: session.userId,
      created_by: session.userId,
    })
    .select('id')
    .single();

  if (setErr || !setRow) {
    if (setErr && /relation .*qty_sets.* does not exist/i.test(setErr.message)) {
      return {
        ok: false,
        message: 'Run supabase/migrations/007_boq_bom_schema.sql in Supabase SQL Editor first.',
      };
    }
    return { ok: false, message: `Could not create quantity package: ${setErr?.message ?? 'Unknown error'}` };
  }

  const { data: revRow, error: revErr } = await supabase
    .from('qty_revisions')
    .insert({
      qty_set_id: setRow.id,
      revision_no: 1,
      status: 'draft',
      need_date: needDate,
      delivery_location: deliveryLocation || `${resolvedProjectName} · ${locationZone}`,
      created_by: session.userId,
    })
    .select('id')
    .single();

  if (revErr || !revRow) {
    return { ok: false, message: `Could not initialize R01: ${revErr?.message ?? 'Unknown error'}` };
  }

  const quarantinedErrors: string[] = [];

  if (sourceMode === 'pilot_silang') {
    const pilot = buildSilangFloorFinishPilotFixture();
    const { data: wiRow } = await supabase
      .from('qty_work_items')
      .insert({
        revision_id: revRow.id,
        qty_set_id: setRow.id,
        work_code: pilot.workItem.work_code,
        trade: pilot.workItem.trade,
        title: pilot.workItem.title,
        work_description: pilot.workItem.work_description,
        location_label: pilot.workItem.location_label,
        work_unit: pilot.workItem.work_unit,
        pricing_mode: pilot.workItem.pricing_mode,
        is_included_in_parent_package: false,
        parent_scope_ref: pilot.workItem.parent_scope_ref,
        labor_rate_cents: pilot.workItem.labor_rate_cents,
        equipment_fixed_cents: pilot.workItem.equipment_fixed_cents,
        selling_method: pilot.workItem.selling_method,
        selling_rate_cents: pilot.workItem.selling_rate_cents,
        cost_code: pilot.workItem.cost_code,
        measurement_notes: pilot.workItem.measurement_notes,
        exclusions_text: pilot.workItem.exclusions_text,
        internal_notes: 'Illustrative pilot package for Silang Residence ground floor finishes.',
        sort_order: 0,
      })
      .select('id')
      .single();

    if (wiRow) {
      await supabase.from('qty_measurements').insert(
        pilot.measurements.map((m, idx) => ({
          work_item_id: wiRow.id,
          revision_id: revRow.id,
          qty_set_id: setRow.id,
          location_name: m.location_name,
          element_name: m.element_name,
          trade: m.trade,
          drawing_ref: m.drawing_ref,
          drawing_rev: m.drawing_rev,
          source_basis: m.source_basis,
          measurement_mode: m.measurement_mode,
          length_m: m.length_m,
          width_m: m.width_m,
          depth_m: m.depth_m,
          repeat_count: m.repeat_count,
          deduction_qty: m.deduction_qty,
          deduction_basis: m.deduction_basis,
          deduction_already_excluded: m.deduction_already_excluded,
          direct_qty: m.direct_qty,
          net_qty: m.net_qty,
          material_spec_code: m.material_spec_code,
          batch_group: m.batch_group,
          verification_state: m.verification_state,
          sort_order: idx,
        })),
      );

      await supabase.from('qty_item_resources').insert(
        pilot.resources.map((r, idx) => ({
          work_item_id: wiRow.id,
          revision_id: revRow.id,
          qty_set_id: setRow.id,
          material_code: r.material_code,
          material_name: r.material_name,
          specification: r.specification,
          consumption_per_unit: r.consumption_per_unit,
          demand_unit: r.demand_unit,
          waste_pct: r.waste_pct,
          waste_included_in_consumption: r.waste_included_in_consumption,
          pack_content: r.pack_content,
          pack_unit: r.pack_unit,
          is_divisible: r.is_divisible,
          min_order_packs: r.min_order_packs,
          price_per_pack_cents: r.price_per_pack_cents,
          price_missing: false,
          price_expires_on: r.price_expires_on,
          supplier_name: r.supplier_name,
          quote_ref: r.quote_ref,
          batch_group: r.batch_group,
          requires_batch_isolation: false,
          is_disabled_by_subcontract: false,
          sort_order: idx,
        })),
      );

      await supabase.from('qty_supply_snapshots').insert(
        pilot.snapshots.map((s) => ({
          qty_set_id: setRow.id,
          material_code: s.material_code,
          batch_group: s.batch_group,
          available_stock_packs: s.available_stock_packs,
          confirmed_inbound_packs: s.confirmed_inbound_packs,
          inbound_expected_date: s.inbound_expected_date,
          inbound_po_ref: s.inbound_po_ref,
          snapshot_note: s.snapshot_note,
          verified_by: session.userId,
        })),
      );
    }
  } else {
    // Load chosen trade template (if any) to seed initial BOQ work item + resource rules
    const { data: tmpl } = await supabase
      .from('qty_work_templates')
      .select('*')
      .eq('template_code', templateCode)
      .maybeSingle<QtyWorkTemplateRow>();

    const { data: wiRow } = await supabase
      .from('qty_work_items')
      .insert({
        revision_id: revRow.id,
        qty_set_id: setRow.id,
        work_code: 'FIN-01',
        trade: tmpl?.trade ?? 'Floor Finishes',
        title: tmpl?.title ?? resolvedTitle,
        work_description: tmpl?.specification ?? resolvedTitle,
        location_label: locationZone,
        work_unit: tmpl?.work_unit ?? 'sqm',
        pricing_mode: sourceMode === 'preliminary' ? 'preliminary_rate' : 'detailed_build_up',
        preliminary_area_qty: sourceMode === 'preliminary' ? num(formData.get('preliminary_area_qty'), 100) : 0,
        labor_rate_cents: Number(tmpl?.default_labor_rate_cents ?? 35000),
        equipment_fixed_cents: Number(tmpl?.default_equipment_fixed_cents ?? 0),
        selling_method: 'manual_rate',
        selling_rate_cents: Number(tmpl?.default_selling_rate_cents ?? 150000),
        sort_order: 0,
      })
      .select('id')
      .single();

    if (wiRow && tmpl && Array.isArray(tmpl.resource_rules) && sourceMode !== 'preliminary') {
      await supabase.from('qty_item_resources').insert(
        tmpl.resource_rules.map((r, idx) => ({
          work_item_id: wiRow.id,
          revision_id: revRow.id,
          qty_set_id: setRow.id,
          material_code: r.material_code,
          material_name: r.material_name,
          consumption_per_unit: r.consumption_per_unit,
          demand_unit: r.demand_unit,
          waste_pct: r.waste_pct,
          waste_included_in_consumption: Boolean(r.waste_included_in_consumption),
          pack_content: r.pack_content,
          pack_unit: r.pack_unit,
          price_per_pack_cents: r.price_per_pack_cents,
          sort_order: idx,
        })),
      );
    }

    // Optional structured CSV measurement import (Room, Length, Width, Deduct, Drawing) — invalid rows quarantined!
    if (wiRow && csvImportText) {
      const lines = csvImportText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const validRows: Array<Record<string, unknown>> = [];
      lines.forEach((line, idx) => {
        if (idx === 0 && /^room|location/i.test(line)) return; // skip header
        const cols = line.split(',').map((c) => c.trim());
        const room = cols[0] ?? '';
        const len = Number.parseFloat(cols[1] ?? '');
        const wid = Number.parseFloat(cols[2] ?? '');
        const ded = Number.parseFloat(cols[3] ?? '0') || 0;
        const drw = cols[4] ?? 'A-03 · Rev 01';
        if (!room || !Number.isFinite(len) || !Number.isFinite(wid) || len <= 0 || wid <= 0) {
          quarantinedErrors.push(`Row ${idx + 1} quarantined: invalid room or dimensions ("${line}").`);
          return;
        }
        const calc = evaluateMeasurementInput({
          mode: 'rect_area',
          lengthM: len,
          widthM: wid,
          deductionQty: ded,
        });
        if (!calc.valid) {
          quarantinedErrors.push(`Row ${idx + 1} quarantined (${room}): ${calc.error}`);
          return;
        }
        validRows.push({
          work_item_id: wiRow.id,
          revision_id: revRow.id,
          qty_set_id: setRow.id,
          location_name: room,
          element_name: 'Floor surface',
          trade: tmpl?.trade ?? 'Floor Finishes',
          drawing_ref: drw,
          source_basis: 'drawn',
          measurement_mode: 'rect_area',
          length_m: len,
          width_m: wid,
          deduction_qty: ded,
          net_qty: calc.netQty,
          verification_state: 'unverified',
          sort_order: idx,
        });
      });
      if (validRows.length > 0) {
        await supabase.from('qty_measurements').insert(validRows);
      }
    }
  }

  await supabase.from('qty_audit_events').insert({
    qty_set_id: setRow.id,
    revision_id: revRow.id,
    event_type: 'quantity_set_created',
    actor_id: session.userId,
    details: { sourceMode, refNo, quarantinedCount: quarantinedErrors.length },
  });

  revalidatePath('/quantities', 'layout');
  revalidatePath('/portal');
  return {
    ok: true,
    qtySetId: setRow.id,
    quarantinedErrors,
    message:
      quarantinedErrors.length > 0
        ? `Created ${refNo} with ${quarantinedErrors.length} invalid CSV row(s) quarantined.`
        : `Created BOQ & BOM package ${refNo} (R01).`,
  };
}

/** Add or update a room / element measurement (B02 & B10 guards enforced server-side!). */
export async function saveMeasurementAction(
  _prev: QtyActionResult,
  formData: FormData,
): Promise<QtyActionResult> {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/quantities' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const qtySetId = String(formData.get('qty_set_id') ?? '');
  const revisionId = String(formData.get('revision_id') ?? '');
  const workItemId = String(formData.get('work_item_id') ?? '');
  const measurementId = String(formData.get('measurement_id') ?? '').trim();
  const locationName = String(formData.get('location_name') ?? '').trim();
  const elementName = String(formData.get('element_name') ?? 'Floor surface').trim();
  const trade = String(formData.get('trade') ?? 'Floor Finishes').trim();
  const drawingRef = String(formData.get('drawing_ref') ?? '').trim();
  const drawingRev = String(formData.get('drawing_rev') ?? 'Rev 01').trim();
  const sourceBasis = String(formData.get('source_basis') ?? 'drawn') as QtySourceBasis;
  const mode = String(formData.get('measurement_mode') ?? 'rect_area') as QtyMeasurementMode;
  const lengthM = num(formData.get('length_m'), 0);
  const widthM = num(formData.get('width_m'), 0);
  const depthM = num(formData.get('depth_m'), 1);
  const repeatCount = num(formData.get('repeat_count'), 1);
  const deductionQty = num(formData.get('deduction_qty'), 0);
  const deductionBasis = (String(formData.get('deduction_basis') ?? 'total') === 'per_unit'
    ? 'per_unit'
    : 'total') as 'total' | 'per_unit';
  const deductionAlreadyExcluded = formData.get('deduction_already_excluded') === 'true';
  const directQty = num(formData.get('direct_qty'), 0);
  const materialSpecCode = String(formData.get('material_spec_code') ?? '').trim();
  const batchGroup = String(formData.get('batch_group') ?? 'default').trim() || 'default';
  const verificationState = String(formData.get('verification_state') ?? 'verified');

  if (locationName.length < 1) {
    return { ok: false, message: 'Enter a room or location name.' };
  }

  const { data: wi } = await supabase
    .from('qty_work_items')
    .select('measurement_notes')
    .eq('id', workItemId)
    .maybeSingle();

  const calc = evaluateMeasurementInput({
    mode,
    lengthM,
    widthM,
    depthM,
    repeatCount,
    deductionQty,
    deductionBasis,
    deductionAlreadyExcluded,
    directQty,
    parentMeasurementNotes: wi?.measurement_notes ?? '',
  });

  if (!calc.valid) {
    return { ok: false, message: calc.error ?? 'Invalid measurement values.' };
  }

  const payload = {
    location_name: locationName,
    element_name: elementName,
    trade,
    drawing_ref: drawingRef,
    drawing_rev: drawingRev,
    source_basis: sourceBasis,
    measurement_mode: mode,
    length_m: lengthM,
    width_m: widthM,
    depth_m: depthM,
    repeat_count: repeatCount,
    deduction_qty: deductionQty,
    deduction_basis: deductionBasis,
    deduction_already_excluded: deductionAlreadyExcluded,
    direct_qty: directQty,
    net_qty: calc.netQty,
    material_spec_code: materialSpecCode,
    batch_group: batchGroup,
    verification_state: verificationState,
    updated_at: new Date().toISOString(),
  };

  if (measurementId && /^[0-9a-f-]{36}$/i.test(measurementId)) {
    const { error } = await supabase
      .from('qty_measurements')
      .update(payload)
      .eq('id', measurementId);
    if (error) return { ok: false, message: error.message };
  } else {
    const { error } = await supabase.from('qty_measurements').insert({
      ...payload,
      work_item_id: workItemId,
      revision_id: revisionId,
      qty_set_id: qtySetId,
    });
    if (error) return { ok: false, message: error.message };
  }

  revalidatePath(`/quantities/${qtySetId}`, 'layout');
  return {
    ok: true,
    message: `Saved ${locationName}: ${calc.formulaLabel} = ${calc.netQty.toFixed(2)}.`,
  };
}

export async function deleteMeasurementAction(
  qtySetId: string,
  measurementId: string,
): Promise<QtyActionResult> {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: `/quantities/${qtySetId}/takeoff` });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  await supabase.from('qty_measurements').delete().eq('id', measurementId);
  revalidatePath(`/quantities/${qtySetId}`, 'layout');
  return { ok: true, message: 'Room measurement removed.' };
}

/** Update BOQ work item pricing mode, labor/equipment/subcontract rates, selling price & parent overlap flag (B01, B04, B11, B19). */
export async function updateWorkItemPricingAction(
  _prev: QtyActionResult,
  formData: FormData,
): Promise<QtyActionResult> {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/quantities' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const qtySetId = String(formData.get('qty_set_id') ?? '');
  const workItemId = String(formData.get('work_item_id') ?? '');
  const title = String(formData.get('title') ?? '').trim();
  const workDescription = String(formData.get('work_description') ?? '').trim();
  const pricingMode = String(formData.get('pricing_mode') ?? 'detailed_build_up') as QtyPricingMode;
  const isIncludedInParent = formData.get('is_included_in_parent_package') === 'true';
  const parentScopeRef = String(formData.get('parent_scope_ref') ?? '').trim();
  const preliminaryQty = num(formData.get('preliminary_area_qty'), 0);
  const laborRate = parsePhpToCents(String(formData.get('labor_rate_php') ?? '0'), true, false) ?? 0;
  const equipFixed = parsePhpToCents(String(formData.get('equipment_fixed_php') ?? '0'), true, false) ?? 0;
  const subRate = parsePhpToCents(String(formData.get('subcontract_rate_php') ?? '0'), true, false) ?? 0;
  const sellingMethod = String(formData.get('selling_method') ?? 'manual_rate') as QtySellingMethod;
  const sellingRate = parsePhpToCents(String(formData.get('selling_rate_php') ?? '0'), true, false) ?? 0;
  const markupPct = num(formData.get('markup_or_margin_pct'), 0);
  const measurementNotes = String(formData.get('measurement_notes') ?? '').trim();
  const exclusionsText = String(formData.get('exclusions_text') ?? '').trim();
  const internalNotes = String(formData.get('internal_notes') ?? '').trim();

  const { error } = await supabase
    .from('qty_work_items')
    .update({
      title: title || 'Work item',
      work_description: workDescription,
      pricing_mode: pricingMode,
      is_included_in_parent_package: isIncludedInParent,
      parent_scope_ref: parentScopeRef,
      preliminary_area_qty: preliminaryQty,
      labor_rate_cents: laborRate,
      equipment_fixed_cents: equipFixed,
      subcontract_rate_cents: subRate,
      selling_method: sellingMethod,
      selling_rate_cents: sellingRate,
      markup_or_margin_pct: markupPct,
      measurement_notes: measurementNotes,
      exclusions_text: exclusionsText,
      internal_notes: internalNotes,
      updated_at: new Date().toISOString(),
    })
    .eq('id', workItemId);

  if (error) return { ok: false, message: error.message };
  revalidatePath(`/quantities/${qtySetId}`, 'layout');
  return { ok: true, message: 'Work item costing and commercial settings updated.' };
}

/** Add a material resource rule to a work item (enforces B08 duplicate waste & B09 pack validation!). */
export async function addResourceToWorkItemAction(
  _prev: QtyActionResult,
  formData: FormData,
): Promise<QtyActionResult> {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/quantities' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const qtySetId = String(formData.get('qty_set_id') ?? '');
  const revisionId = String(formData.get('revision_id') ?? '');
  const workItemId = String(formData.get('work_item_id') ?? '');
  const materialCode = String(formData.get('material_code') ?? '').trim().toUpperCase();
  const materialName = String(formData.get('material_name') ?? '').trim();
  const consumption = num(formData.get('consumption_per_unit'), 0);
  const demandUnit = String(formData.get('demand_unit') ?? 'sqm').trim();
  const wastePct = num(formData.get('waste_pct'), 0);
  const wasteIncluded = formData.get('waste_included_in_consumption') === 'true';
  const packContent = num(formData.get('pack_content'), 0);
  const packUnit = String(formData.get('pack_unit') ?? 'box').trim();
  const priceCents = parsePhpToCents(String(formData.get('price_per_pack_php') ?? '0'), true, false) ?? 0;
  const priceExpiresOn = String(formData.get('price_expires_on') ?? '').trim() || null;
  const supplierName = String(formData.get('supplier_name') ?? '').trim();
  const batchGroup = String(formData.get('batch_group') ?? 'default').trim() || 'default';
  const requiresBatch = formData.get('requires_batch_isolation') === 'true';

  if (!materialCode || !materialName || consumption <= 0) {
    return { ok: false, message: 'Enter material code, name, and positive consumption factor.' };
  }
  if (wasteIncluded && wastePct > 0) {
    return {
      ok: false,
      message: 'Waste percentage rejected (B08): consumption factor already includes waste allowance.',
    };
  }
  if (packContent <= 0 || !packUnit) {
    return {
      ok: false,
      message: 'Pack content must be greater than zero with a valid pack unit (B09).',
    };
  }

  const { error } = await supabase.from('qty_item_resources').insert({
    work_item_id: workItemId,
    revision_id: revisionId,
    qty_set_id: qtySetId,
    material_code: materialCode,
    material_name: materialName,
    consumption_per_unit: consumption,
    demand_unit: demandUnit,
    waste_pct: wastePct,
    waste_included_in_consumption: wasteIncluded,
    pack_content: packContent,
    pack_unit: packUnit,
    price_per_pack_cents: priceCents,
    price_missing: priceCents <= 0,
    price_expires_on: priceExpiresOn,
    supplier_name: supplierName,
    batch_group: batchGroup,
    requires_batch_isolation: requiresBatch,
  });

  if (error) return { ok: false, message: error.message };
  revalidatePath(`/quantities/${qtySetId}`, 'layout');
  return { ok: true, message: `Added ${materialCode} (${materialName}) to BOM calculation.` };
}

/** Update stock, confirmed inbound, expected delivery date, or receive inbound into stock (B05, B06, B15). */
export async function upsertSupplySnapshotAction(
  _prev: QtyActionResult,
  formData: FormData,
): Promise<QtyActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/quantities' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const qtySetId = String(formData.get('qty_set_id') ?? '');
  const materialCode = String(formData.get('material_code') ?? '').trim().toUpperCase();
  const batchGroup = String(formData.get('batch_group') ?? 'default').trim() || 'default';
  const availableStock = Math.max(0, num(formData.get('available_stock_packs'), 0));
  const confirmedInbound = Math.max(0, num(formData.get('confirmed_inbound_packs'), 0));
  const expectedDate = String(formData.get('inbound_expected_date') ?? '').trim() || null;
  const inboundPoRef = String(formData.get('inbound_po_ref') ?? '').trim();
  const priorIssued = Math.max(0, num(formData.get('prior_issued_packs'), 0));
  const returnedAccepted = Math.max(0, num(formData.get('returned_accepted_packs'), 0));
  const isStale = formData.get('snapshot_is_stale') === 'true';
  const snapshotNote = String(formData.get('snapshot_note') ?? '').trim();

  const { error } = await supabase.from('qty_supply_snapshots').upsert(
    {
      qty_set_id: qtySetId,
      material_code: materialCode,
      batch_group: batchGroup,
      available_stock_packs: availableStock,
      confirmed_inbound_packs: confirmedInbound,
      inbound_expected_date: expectedDate,
      inbound_po_ref: inboundPoRef,
      prior_issued_packs: priorIssued,
      returned_accepted_packs: returnedAccepted,
      snapshot_is_stale: isStale,
      snapshot_note: snapshotNote,
      verified_by: session.userId,
      snapshot_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'qty_set_id,material_code,batch_group' },
  );

  if (error) return { ok: false, message: error.message };
  revalidatePath(`/quantities/${qtySetId}/requests`);
  return {
    ok: true,
    message: `Supply snapshot saved for ${materialCode} (stock ${availableStock}, inbound ${confirmedInbound}). No payment or accomplishment posted.`,
  };
}

/** B15: Receive confirmed inbound packs into available site stock once — zero double count or net shortage change! */
export async function receiveInboundToStockAction(
  qtySetId: string,
  materialCode: string,
  batchGroup: string,
  receivePacks: number,
): Promise<QtyActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: `/quantities/${qtySetId}/requests` });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: snap } = await supabase
    .from('qty_supply_snapshots')
    .select('*')
    .eq('qty_set_id', qtySetId)
    .eq('material_code', materialCode)
    .eq('batch_group', batchGroup)
    .maybeSingle<QtySupplySnapshotRow>();

  if (!snap) return { ok: false, message: 'Supply snapshot not found.' };
  const move = Math.min(Number(snap.confirmed_inbound_packs), Math.max(0, receivePacks));
  if (move <= 0) return { ok: false, message: 'No inbound packs remaining to receive.' };

  await supabase
    .from('qty_supply_snapshots')
    .update({
      available_stock_packs: Number(snap.available_stock_packs) + move,
      confirmed_inbound_packs: Number(snap.confirmed_inbound_packs) - move,
      verified_by: session.userId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', snap.id);

  revalidatePath(`/quantities/${qtySetId}/requests`);
  return {
    ok: true,
    message: `Received ${move} inbound pack(s) of ${materialCode} into available stock (zero double count, zero cash or accomplishment posted).`,
  };
}

/** B16 & B18: Atomic material request creation via Postgres RPC (idempotent retry + FOR UPDATE stock guard + zero payment/progress). */
export async function createMaterialRequestAction(
  _prev: QtyActionResult,
  formData: FormData,
): Promise<QtyActionResult> {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/quantities' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const qtySetId = String(formData.get('qty_set_id') ?? '');
  const revisionId = String(formData.get('revision_id') ?? '');
  const submissionKey = String(formData.get('submission_key') ?? '').trim().slice(0, 120);
  const needDate = String(formData.get('need_date') ?? '').trim() || getManilaTodayIso();
  const deliveryLocation = String(formData.get('delivery_location') ?? '').trim();
  const submitForReview = formData.get('submit_for_review') === 'true';

  // Server-side recomputation of BOM + supply netting (never trust client-computed totals!)
  const [wiRes, measRes, resRes, snapRes] = await Promise.all([
    supabase.from('qty_work_items').select('*').eq('revision_id', revisionId),
    supabase.from('qty_measurements').select('*').eq('revision_id', revisionId),
    supabase.from('qty_item_resources').select('*').eq('revision_id', revisionId),
    supabase.from('qty_supply_snapshots').select('*').eq('qty_set_id', qtySetId),
  ]);

  const evaluation = evaluateQuantityRevision({
    workItems: (wiRes.data ?? []) as QtyWorkItemRow[],
    measurements: (measRes.data ?? []) as QtyMeasurementRow[],
    resources: (resRes.data ?? []) as QtyItemResourceRow[],
    todayIso: getManilaTodayIso(),
  });

  if (!evaluation.canRelease) {
    return {
      ok: false,
      message: `Resolve BOM blockers before requesting materials: ${evaluation.releaseBlockers[0]}`,
    };
  }

  const netting = computeSupplyNetting({
    bomGroups: evaluation.bomGroups,
    snapshots: (snapRes.data ?? []) as QtySupplySnapshotRow[],
    needDateIso: needDate,
  });

  if (netting.stockCheckRequired) {
    return {
      ok: false,
      message: 'Stock check required: refresh stale stock snapshots before submitting a purchase request.',
    };
  }

  const requestLines = netting.lines
    .filter((l) => l.requestPacks > 0)
    .map((l) => ({
      materialCode: l.materialCode,
      materialName: l.materialName,
      batchGroup: l.batchGroup,
      packUnit: l.packUnit,
      fullNeedPacks: l.fullNeedPacks,
      availableStockPacks: l.availableStockPacks,
      onTimeInboundPacks: l.onTimeInboundPacks,
      requestPacks: l.requestPacks,
      estimatedCostCents: l.estimatedRequestCostCents,
    }));

  if (requestLines.length === 0) {
    return { ok: false, message: 'All material requirements are already covered by stock and on-time orders.' };
  }

  const timingNotes = netting.timingGaps.map((g) => g.warning).join(' ');

  const { data, error } = await supabase.rpc('qty_reserve_and_create_request', {
    p_qty_set_id: qtySetId,
    p_revision_id: revisionId,
    p_submission_key: submissionKey,
    p_need_date: needDate,
    p_delivery_location: deliveryLocation,
    p_total_estimated_cents: netting.newPurchaseNeedCents,
    p_lines_snapshot: requestLines,
    p_timing_gap_notes: timingNotes,
    p_submit_for_review: submitForReview,
  });

  if (error) {
    return { ok: false, message: error.message || 'Could not create material request.' };
  }

  const out = (data ?? {}) as { request_ref?: string; reused?: boolean; status?: string };
  revalidatePath(`/quantities/${qtySetId}`, 'layout');
  return {
    ok: true,
    requestRef: out.request_ref,
    message: out.reused
      ? `Reused existing request ${out.request_ref} (retry safely ignored without duplicating reservation).`
      : `Material request ${out.request_ref} saved (${out.status}) — sent to procurement review with zero payment or accomplishment posted.`,
  };
}

/** Update revision status (draft -> in_review -> approved -> released) with server-side validation. */
export async function transitionRevisionStatusAction(
  _prev: QtyActionResult,
  formData: FormData,
): Promise<QtyActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/quantities' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const qtySetId = String(formData.get('qty_set_id') ?? '');
  const revisionId = String(formData.get('revision_id') ?? '');
  const nextStatus = String(formData.get('next_status') ?? 'in_review') as QtyRevisionStatus;
  const reviewNotes = String(formData.get('review_notes') ?? '').trim();

  if ((nextStatus === 'approved' || nextStatus === 'released') && session.profile.role !== 'admin') {
    return { ok: false, message: 'Only Admin / Approver can approve or release a BOQ & BOM revision.' };
  }

  const [wiRes, measRes, resRes] = await Promise.all([
    supabase.from('qty_work_items').select('*').eq('revision_id', revisionId),
    supabase.from('qty_measurements').select('*').eq('revision_id', revisionId),
    supabase.from('qty_item_resources').select('*').eq('revision_id', revisionId),
  ]);

  const evaluation = evaluateQuantityRevision({
    workItems: (wiRes.data ?? []) as QtyWorkItemRow[],
    measurements: (measRes.data ?? []) as QtyMeasurementRow[],
    resources: (resRes.data ?? []) as QtyItemResourceRow[],
    todayIso: getManilaTodayIso(),
  });

  if ((nextStatus === 'approved' || nextStatus === 'released') && !evaluation.canRelease) {
    return {
      ok: false,
      message: `Cannot approve/release: ${evaluation.releaseBlockers.join(' ')}`,
    };
  }

  const nowIso = new Date().toISOString();
  await supabase
    .from('qty_revisions')
    .update({
      status: nextStatus,
      review_notes: reviewNotes,
      content_hash: evaluation.contentHash,
      approved_by: nextStatus === 'approved' || nextStatus === 'released' ? session.userId : null,
      approved_at: nextStatus === 'approved' || nextStatus === 'released' ? nowIso : null,
      released_at: nextStatus === 'released' ? nowIso : null,
      updated_at: nowIso,
    })
    .eq('id', revisionId);

  if (nextStatus === 'released') {
    await supabase
      .from('qty_revisions')
      .update({ status: 'superseded', updated_at: nowIso })
      .eq('qty_set_id', qtySetId)
      .neq('id', revisionId)
      .in('status', ['approved', 'released']);
  }

  await supabase
    .from('qty_sets')
    .update({ latest_status: nextStatus, updated_at: nowIso })
    .eq('id', qtySetId);

  await supabase.from('qty_audit_events').insert({
    qty_set_id: qtySetId,
    revision_id: revisionId,
    event_type: `revision_${nextStatus}`,
    actor_id: session.userId,
    details: { contentHash: evaluation.contentHash, reviewNotes },
  });

  revalidatePath(`/quantities/${qtySetId}`, 'layout');
  revalidatePath('/quantities');
  return {
    ok: true,
    message: `Revision updated to "${nextStatus.replace('_', ' ')}" (hash ${evaluation.contentHash}). No automatic cash posting or site accomplishment created.`,
  };
}

/** B13, B14 & B20: Create next revision (R01 -> R02) cloning all work items, measurements & resources while preserving R01! */
export async function createNextRevisionAction(
  _prev: QtyActionResult,
  formData: FormData,
): Promise<QtyActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/quantities' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const qtySetId = String(formData.get('qty_set_id') ?? '');
  const sourceRevId = String(formData.get('source_revision_id') ?? '');
  const changeReason = String(formData.get('change_reason') ?? '').trim();

  const { data: setRow } = await supabase
    .from('qty_sets')
    .select('current_rev_no, is_pre_contract')
    .eq('id', qtySetId)
    .maybeSingle();

  const { data: srcRev } = await supabase
    .from('qty_revisions')
    .select('*')
    .eq('id', sourceRevId)
    .maybeSingle();

  if (!setRow || !srcRev) return { ok: false, message: 'Source revision not found.' };

  const nextRevNo = Number(setRow.current_rev_no) + 1;

  const { data: newRev, error: revErr } = await supabase
    .from('qty_revisions')
    .insert({
      qty_set_id: qtySetId,
      revision_no: nextRevNo,
      status: 'draft',
      need_date: srcRev.need_date,
      delivery_location: srcRev.delivery_location,
      change_reason: changeReason || `Revision R0${nextRevNo} created from R0${srcRev.revision_no}`,
      created_by: session.userId,
    })
    .select('id')
    .single();

  if (revErr || !newRev) {
    return { ok: false, message: `Could not create R0${nextRevNo}: ${revErr?.message ?? 'Unknown error'}` };
  }

  const [wiRes, measRes, resRes] = await Promise.all([
    supabase.from('qty_work_items').select('*').eq('revision_id', sourceRevId),
    supabase.from('qty_measurements').select('*').eq('revision_id', sourceRevId),
    supabase.from('qty_item_resources').select('*').eq('revision_id', sourceRevId),
  ]);

  const oldToNewWi = new Map<string, string>();
  for (const wi of (wiRes.data ?? []) as QtyWorkItemRow[]) {
    const { data: cloned } = await supabase
      .from('qty_work_items')
      .insert({
        revision_id: newRev.id,
        qty_set_id: qtySetId,
        work_code: wi.work_code,
        trade: wi.trade,
        title: wi.title,
        work_description: wi.work_description,
        location_label: wi.location_label,
        work_unit: wi.work_unit,
        pricing_mode: wi.pricing_mode,
        is_included_in_parent_package: wi.is_included_in_parent_package,
        parent_scope_ref: wi.parent_scope_ref,
        preliminary_area_qty: wi.preliminary_area_qty,
        labor_rate_cents: wi.labor_rate_cents,
        equipment_fixed_cents: wi.equipment_fixed_cents,
        subcontract_rate_cents: wi.subcontract_rate_cents,
        selling_method: wi.selling_method,
        selling_rate_cents: wi.selling_rate_cents,
        markup_or_margin_pct: wi.markup_or_margin_pct,
        cost_code: wi.cost_code,
        pm_task_id: wi.pm_task_id,
        measurement_notes: wi.measurement_notes,
        exclusions_text: wi.exclusions_text,
        internal_notes: wi.internal_notes,
        sort_order: wi.sort_order,
      })
      .select('id')
      .single();
    if (cloned) oldToNewWi.set(wi.id, cloned.id);
  }

  const measClones = ((measRes.data ?? []) as QtyMeasurementRow[])
    .filter((m) => oldToNewWi.has(m.work_item_id))
    .map((m) => ({
      work_item_id: oldToNewWi.get(m.work_item_id),
      revision_id: newRev.id,
      qty_set_id: qtySetId,
      location_name: m.location_name,
      element_name: m.element_name,
      trade: m.trade,
      drawing_ref: m.drawing_ref,
      drawing_rev: m.drawing_rev,
      source_basis: m.source_basis,
      measurement_mode: m.measurement_mode,
      length_m: m.length_m,
      width_m: m.width_m,
      depth_m: m.depth_m,
      repeat_count: m.repeat_count,
      deduction_qty: m.deduction_qty,
      deduction_basis: m.deduction_basis,
      deduction_already_excluded: m.deduction_already_excluded,
      direct_qty: m.direct_qty,
      net_qty: m.net_qty,
      material_spec_code: m.material_spec_code,
      batch_group: m.batch_group,
      verification_state: m.verification_state,
      notes: m.notes,
      sort_order: m.sort_order,
    }));

  if (measClones.length > 0) {
    await supabase.from('qty_measurements').insert(measClones);
  }

  const resClones = ((resRes.data ?? []) as QtyItemResourceRow[])
    .filter((r) => oldToNewWi.has(r.work_item_id))
    .map((r) => ({
      work_item_id: oldToNewWi.get(r.work_item_id),
      revision_id: newRev.id,
      qty_set_id: qtySetId,
      material_code: r.material_code,
      material_name: r.material_name,
      specification: r.specification,
      consumption_per_unit: r.consumption_per_unit,
      demand_unit: r.demand_unit,
      waste_pct: r.waste_pct,
      waste_included_in_consumption: r.waste_included_in_consumption,
      pack_content: r.pack_content,
      pack_unit: r.pack_unit,
      is_divisible: r.is_divisible,
      min_order_packs: r.min_order_packs,
      price_per_pack_cents: r.price_per_pack_cents,
      price_missing: r.price_missing,
      price_expires_on: r.price_expires_on,
      supplier_name: r.supplier_name,
      quote_ref: r.quote_ref,
      batch_group: r.batch_group,
      requires_batch_isolation: r.requires_batch_isolation,
      is_disabled_by_subcontract: r.is_disabled_by_subcontract,
      sort_order: r.sort_order,
    }));

  if (resClones.length > 0) {
    await supabase.from('qty_item_resources').insert(resClones);
  }

  await supabase
    .from('qty_sets')
    .update({ current_rev_no: nextRevNo, latest_status: 'draft', updated_at: new Date().toISOString() })
    .eq('id', qtySetId);

  revalidatePath(`/quantities/${qtySetId}`, 'layout');
  return {
    ok: true,
    message: setRow.is_pre_contract
      ? `Created R0${nextRevNo} draft (original R0${srcRev.revision_no} preserved). Send approved differences to a new Quotation revision.`
      : `Created R0${nextRevNo} draft (signed R0${srcRev.revision_no} preserved). Route any scope/price changes through Change Order approval.`,
  };
}

/** Save / update a material rate in the shared library (/quantities/library). */
export async function saveLibraryMaterialAction(
  _prev: QtyActionResult,
  formData: FormData,
): Promise<QtyActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/quantities/library' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const code = String(formData.get('material_code') ?? '').trim().toUpperCase();
  const name = String(formData.get('name') ?? '').trim();
  const packContent = num(formData.get('pack_content'), 1);
  const priceCents = parsePhpToCents(String(formData.get('unit_price_php') ?? '0'), true, false) ?? 0;

  if (code.length < 2 || name.length < 2 || packContent <= 0) {
    return { ok: false, message: 'Provide material code, name, and positive pack content.' };
  }

  const { error } = await supabase.from('qty_materials_library').upsert(
    {
      material_code: code,
      name,
      specification: String(formData.get('specification') ?? '').trim(),
      trade: String(formData.get('trade') ?? 'Finishes').trim(),
      demand_unit: String(formData.get('demand_unit') ?? 'sqm').trim(),
      pack_unit: String(formData.get('pack_unit') ?? 'box').trim(),
      pack_content: packContent,
      min_order_packs: Math.max(0, num(formData.get('min_order_packs'), 1)),
      unit_price_cents: priceCents,
      supplier_name: String(formData.get('supplier_name') ?? '').trim(),
      quote_ref: String(formData.get('quote_ref') ?? '').trim(),
      expires_on: String(formData.get('expires_on') ?? '').trim() || null,
      is_sample: false,
      reviewed_by: session.userId,
      created_by: session.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'material_code' },
  );

  if (error) return { ok: false, message: error.message };
  revalidatePath('/quantities/library');
  return { ok: true, message: `Material ${code} (${name}) saved to Rate Library.` };
}

/** Upload a private supplier quote, drawing, or site photo into qty-files (B17). */
export async function uploadQuantityFileAction(
  _prev: QtyActionResult,
  formData: FormData,
): Promise<QtyActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/quantities' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const qtySetId = String(formData.get('qty_set_id') ?? '');
  const title = String(formData.get('title') ?? '').trim();
  const fileKind = String(formData.get('file_kind') ?? 'supplier_quote');
  const file = formData.get('file');

  if (!title || !(file instanceof File) || file.size === 0) {
    return { ok: false, message: 'Provide a document title and choose a file to upload.' };
  }
  if (file.size > MAX_RECEIPT_BYTES) return { ok: false, message: 'File exceeds 5 MB limit.' };
  if (!ALLOWED_RECEIPT_MIMES.includes(file.type as (typeof ALLOWED_RECEIPT_MIMES)[number])) {
    return { ok: false, message: 'File must be PDF, JPEG, PNG, or WebP.' };
  }

  const ext = MIME_TO_EXT[file.type] ?? 'bin';
  const storagePath = `${qtySetId}/${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const { error: upErr } = await supabase.storage
    .from('qty-files')
    .upload(storagePath, buffer, { contentType: file.type, upsert: false });

  if (upErr) return { ok: false, message: `Upload failed: ${upErr.message}` };

  const { error } = await supabase.from('qty_files').insert({
    qty_set_id: qtySetId,
    file_kind: fileKind,
    title,
    storage_path: storagePath,
    file_name: file.name.slice(0, 200),
    is_client_visible: fileKind === 'drawing',
    uploaded_by: session.userId,
  });

  if (error) return { ok: false, message: error.message };
  revalidatePath(`/quantities/${qtySetId}/review`);
  return { ok: true, message: `Uploaded private file "${title}".` };
}
