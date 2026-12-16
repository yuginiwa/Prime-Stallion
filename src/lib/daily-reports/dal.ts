import type { ProjectRow } from '@/domain/cashflow';
import type {
  DcrClientReleaseRow,
  DcrEventActionRow,
  DcrEvidenceRow,
  DcrProgressMovementRow,
  DcrReportRow,
  DcrSlotRow,
  DcrWorkClaimRow,
} from '@/domain/daily-reports';
import type { PmProjectRow, PmTaskRow } from '@/domain/pm';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type DcrDataset = {
  schemaReady: boolean;
  slots: DcrSlotRow[];
  reports: DcrReportRow[];
  claims: DcrWorkClaimRow[];
  movements: DcrProgressMovementRow[];
  events: DcrEventActionRow[];
  evidence: DcrEvidenceRow[];
  releases: DcrClientReleaseRow[];
  projects: ProjectRow[];
  pmProjects: PmProjectRow[];
  pmTasks: PmTaskRow[];
};

const EMPTY_DATASET: DcrDataset = {
  schemaReady: false,
  slots: [],
  reports: [],
  claims: [],
  movements: [],
  events: [],
  evidence: [],
  releases: [],
  projects: [],
  pmProjects: [],
  pmTasks: [],
};

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export async function getDcrDataset(): Promise<DcrDataset> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return EMPTY_DATASET;

  const [
    slotRes,
    repRes,
    claimRes,
    movRes,
    evRes,
    photoRes,
    relRes,
    projRes,
    pmProjRes,
    pmTaskRes,
  ] = await Promise.all([
    supabase.from('dcr_slots').select('*').order('service_date', { ascending: false }).limit(200),
    supabase.from('dcr_reports').select('*').order('service_date', { ascending: false }).order('created_at', { ascending: false }).limit(200),
    supabase.from('dcr_work_claims').select('*').order('created_at', { ascending: false }).limit(400),
    supabase.from('dcr_progress_movements').select('*').order('created_at', { ascending: false }).limit(400),
    supabase.from('dcr_events_actions').select('*').order('created_at', { ascending: false }).limit(300),
    supabase.from('dcr_evidence').select('*').order('created_at', { ascending: false }).limit(300),
    supabase.from('dcr_client_releases').select('*').order('created_at', { ascending: false }).limit(100),
    supabase.from('cf_projects').select('*').eq('is_archived', false).order('code', { ascending: true }),
    supabase.from('pm_projects').select('*').order('created_at', { ascending: false }),
    supabase.from('pm_tasks').select('*').order('sort_order', { ascending: true }).limit(500),
  ]);

  if (repRes.error || claimRes.error || slotRes.error) {
    return {
      ...EMPTY_DATASET,
      schemaReady: false,
      projects: (projRes.data ?? []) as ProjectRow[],
    };
  }

  return {
    schemaReady: true,
    slots: (slotRes.data ?? []) as DcrSlotRow[],
    reports: ((repRes.data ?? []) as DcrReportRow[]).map((r) => ({
      ...r,
      revision_no: num(r.revision_no) || 1,
    })),
    claims: ((claimRes.data ?? []) as DcrWorkClaimRow[]).map((c) => ({
      ...c,
      daily_target_qty: num(c.daily_target_qty),
      approved_scope_qty: num(c.approved_scope_qty),
      prior_verified_qty: num(c.prior_verified_qty),
      reported_qty: num(c.reported_qty),
      accepted_qty: num(c.accepted_qty),
      held_qty: num(c.held_qty),
      returned_qty: num(c.returned_qty),
      rejected_qty: num(c.rejected_qty),
    })),
    movements: ((movRes.data ?? []) as DcrProgressMovementRow[]).map((m) => ({
      ...m,
      signed_qty: num(m.signed_qty),
      held_qty: num(m.held_qty),
      returned_qty: num(m.returned_qty),
      rejected_qty: num(m.rejected_qty),
    })),
    events: (evRes.data ?? []) as DcrEventActionRow[],
    evidence: (photoRes.data ?? []) as DcrEvidenceRow[],
    releases: ((relRes.data ?? []) as DcrClientReleaseRow[]).map((rel) => ({
      ...rel,
      release_version: num(rel.release_version) || 1,
      verified_pct: num(rel.verified_pct),
      planned_pct: rel.planned_pct === null || rel.planned_pct === undefined ? null : num(rel.planned_pct),
      approved_evidence_ids: Array.isArray(rel.approved_evidence_ids)
        ? (rel.approved_evidence_ids as string[])
        : [],
    })),
    projects: (projRes.data ?? []) as ProjectRow[],
    pmProjects: (pmProjRes.data ?? []) as PmProjectRow[],
    pmTasks: (pmTaskRes.data ?? []) as PmTaskRow[],
  };
}
