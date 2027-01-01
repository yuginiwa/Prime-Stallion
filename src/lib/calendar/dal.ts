import 'server-only';
import type { CalendarEventRow } from '@/domain/calendar';
import type { ProjectRow } from '@/domain/cashflow';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type CalendarDataset = {
  schemaReady: boolean;
  events: CalendarEventRow[];
  projects: Pick<ProjectRow, 'id' | 'code' | 'name'>[];
};

const EMPTY_DATASET: CalendarDataset = {
  schemaReady: false,
  events: [],
  projects: [],
};

export async function getCalendarDataset(): Promise<CalendarDataset> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return EMPTY_DATASET;

  const [evRes, projRes] = await Promise.all([
    supabase
      .from('cal_events')
      .select('*')
      .order('start_date', { ascending: true })
      .order('start_time', { ascending: true, nullsFirst: false })
      .limit(1000),
    supabase
      .from('cf_projects')
      .select('id, code, name')
      .eq('is_archived', false)
      .order('code', { ascending: true }),
  ]);

  const projects = (!projRes.error && projRes.data ? projRes.data : []) as Pick<
    ProjectRow,
    'id' | 'code' | 'name'
  >[];

  if (evRes.error) {
    return {
      schemaReady: false,
      events: [],
      projects,
    };
  }

  return {
    schemaReady: true,
    events: (evRes.data ?? []) as CalendarEventRow[],
    projects,
  };
}
