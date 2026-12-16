-- ============================================================================
-- Prime Stallion Clean Production Start — Remove All Pre-Loaded Sample Data
-- Migration 011
-- Safe, idempotent cleanup script for live Supabase databases that previously
-- ran migrations 004–010 or loaded any Silang/Carmona sample records.
-- Preserves user_profiles, Cash Flow categories, and PS-OVERHEAD intact.
-- ============================================================================

do $$
begin
  -- 1. Inventory (/inventory): delete child rows referencing sample locations/items first (respects ON DELETE RESTRICT)
  if to_regclass('public.inv_counts') is not null then
    delete from public.inv_counts
      where count_ref = 'CT-0019'
         or location_id in (select id from public.inv_locations where is_sample = true)
         or item_id in (select id from public.inv_items where is_sample = true);
  end if;

  if to_regclass('public.inv_tool_events') is not null then
    delete from public.inv_tool_events
      where tool_id in (
        select id from public.inv_tools
        where is_sample = true or asset_tag in ('TL-0042', 'TL-0043', 'TL-0051', 'TL-0054')
      );
  end if;

  if to_regclass('public.inv_tools') is not null then
    delete from public.inv_tools
      where is_sample = true
         or asset_tag in ('TL-0042', 'TL-0043', 'TL-0051', 'TL-0054');
  end if;

  if to_regclass('public.inv_transfers') is not null then
    delete from public.inv_transfers
      where transfer_ref = 'TR-0036'
         or from_location_id in (select id from public.inv_locations where is_sample = true)
         or to_location_id in (select id from public.inv_locations where is_sample = true)
         or item_id in (select id from public.inv_items where is_sample = true);
  end if;

  if to_regclass('public.inv_movements') is not null then
    delete from public.inv_movements
      where source_event_key like 'pilot:%'
         or movement_ref in ('OP-0001', 'RC-0024', 'IS-0042', 'RT-0018')
         or location_id in (select id from public.inv_locations where is_sample = true)
         or destination_location_id in (select id from public.inv_locations where is_sample = true)
         or item_id in (select id from public.inv_items where is_sample = true);
  end if;

  if to_regclass('public.inv_reservations') is not null then
    delete from public.inv_reservations
      where demand_id in (select id from public.inv_demands where demand_ref like 'DEM-PS026-%')
         or location_id in (select id from public.inv_locations where is_sample = true)
         or item_id in (select id from public.inv_items where is_sample = true);
  end if;

  if to_regclass('public.inv_demands') is not null then
    delete from public.inv_demands
      where demand_ref like 'DEM-PS026-%'
         or location_id in (select id from public.inv_locations where is_sample = true)
         or item_id in (select id from public.inv_items where is_sample = true);
  end if;

  if to_regclass('public.inv_stock_balances') is not null then
    delete from public.inv_stock_balances
      where location_id in (select id from public.inv_locations where is_sample = true)
         or item_id in (select id from public.inv_items where is_sample = true);
  end if;

  if to_regclass('public.inv_items') is not null then
    delete from public.inv_items where is_sample = true;
  end if;

  if to_regclass('public.inv_locations') is not null then
    delete from public.inv_locations where is_sample = true;
  end if;

  -- Reset inventory sequences to start cleanly at 1
  if to_regclass('public.inv_issue_seq') is not null then execute 'alter sequence public.inv_issue_seq restart with 1'; end if;
  if to_regclass('public.inv_return_seq') is not null then execute 'alter sequence public.inv_return_seq restart with 1'; end if;
  if to_regclass('public.inv_receipt_seq') is not null then execute 'alter sequence public.inv_receipt_seq restart with 1'; end if;
  if to_regclass('public.inv_transfer_seq') is not null then execute 'alter sequence public.inv_transfer_seq restart with 1'; end if;
  if to_regclass('public.inv_count_seq') is not null then execute 'alter sequence public.inv_count_seq restart with 1'; end if;
  if to_regclass('public.inv_adj_seq') is not null then execute 'alter sequence public.inv_adj_seq restart with 1'; end if;

  -- 2. Procurement (/procurement): remove seeded Supplier A/B/C & any Silang pilot requests/orders
  if to_regclass('public.proc_orders') is not null then
    delete from public.proc_orders
      where project_code = 'PS-026'
        and project_name = 'Silang Residence'
        and supplier_name in ('Supplier A', 'Supplier B', 'Supplier C');
  end if;

  if to_regclass('public.proc_requests') is not null then
    delete from public.proc_requests
      where project_code = 'PS-026'
        and project_name = 'Silang Residence'
        and prior_order_note like '%five tile boxes already on prior order%';
  end if;

  if to_regclass('public.proc_suppliers') is not null then
    delete from public.proc_suppliers
      where is_sample = true
         or supplier_code in ('SUP-A', 'SUP-B', 'SUP-C');
  end if;

  if to_regclass('public.proc_pr_seq') is not null then execute 'alter sequence public.proc_pr_seq restart with 1'; end if;
  if to_regclass('public.proc_rfq_seq') is not null then execute 'alter sequence public.proc_rfq_seq restart with 1'; end if;
  if to_regclass('public.proc_po_seq') is not null then execute 'alter sequence public.proc_po_seq restart with 1'; end if;
  if to_regclass('public.proc_gr_seq') is not null then execute 'alter sequence public.proc_gr_seq restart with 1'; end if;

  -- 3. BOQ & BOM Generator (/quantities): remove sample materials, sample templates & Silang pilot sets
  if to_regclass('public.qty_materials_library') is not null then
    delete from public.qty_materials_library where is_sample = true;
  end if;

  if to_regclass('public.qty_work_templates') is not null then
    delete from public.qty_work_templates
      where template_code in ('TMPL-FIN-TILE', 'TMPL-MAS-CHB4', 'TMPL-PNT-INT');
  end if;

  if to_regclass('public.qty_sets') is not null then
    delete from public.qty_sets
      where project_code = 'PS-026'
        and project_name = 'Silang Residence'
        and title = 'Floor finishes — Silang Residence';
  end if;

  -- 4. Construction Cost Estimator (/estimates): remove seeded inactive_example rates cleanly
  if to_regclass('public.est_scenario_lines') is not null and to_regclass('public.est_rate_versions') is not null then
    update public.est_scenario_lines
      set rate_version_id = null
      where rate_version_id in (
        select id from public.est_rate_versions
        where status = 'inactive_example'
           or code in ('EX-BARE-22K', 'EX-STD-27K', 'EX-STD-28K', 'EX-ELEG-33K', 'EX-ROOF-28K')
      );
  end if;

  if to_regclass('public.est_rate_versions') is not null then
    delete from public.est_rate_versions
      where status = 'inactive_example'
         or code in ('EX-BARE-22K', 'EX-STD-27K', 'EX-STD-28K', 'EX-ELEG-33K', 'EX-ROOF-28K');
  end if;

  -- 5. Quotations (/quotations): remove any saved Silang Residence sample drafts
  if to_regclass('public.qtn_quotations') is not null then
    delete from public.qtn_quotations
      where client_name = 'Silang Residence Client (Sample)'
        and project_name = 'Silang Residence';
  end if;
end $$;
