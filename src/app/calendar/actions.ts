'use server';

import { revalidatePath } from 'next/cache';
import {
  calendarEventSchema,
  type CalendarEventStatus,
} from '@/domain/calendar';
import { canEncode, isAdmin, requireCashflowSession } from '@/lib/cashflow/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type CalendarActionState = {
  ok: boolean;
  error?: string;
  message?: string;
  eventId?: string;
  eventRef?: string;
};

function revalidateCalendar() {
  revalidatePath('/calendar');
  revalidatePath('/portal');
}

function getStr(fd: FormData, key: string): string {
  return String(fd.get(key) ?? '').trim();
}

function parseEventFormData(fd: FormData) {
  const reminderRaw = getStr(fd, 'reminder_minutes');
  const reminderParsed = reminderRaw ? Number(reminderRaw) : null;
  const startDate = getStr(fd, 'start_date');
  const endDate = getStr(fd, 'end_date') || startDate;
  const allDay = getStr(fd, 'all_day') === 'true' || getStr(fd, 'all_day') === 'on';

  return calendarEventSchema.safeParse({
    title: getStr(fd, 'title'),
    event_type: getStr(fd, 'event_type') || 'meeting',
    status: getStr(fd, 'status') || 'scheduled',
    priority: getStr(fd, 'priority') || 'normal',
    start_date: startDate,
    end_date: endDate,
    all_day: allDay,
    start_time: allDay ? '' : getStr(fd, 'start_time'),
    end_time: allDay ? '' : getStr(fd, 'end_time'),
    location: getStr(fd, 'location'),
    meeting_link: getStr(fd, 'meeting_link'),
    cf_project_id: getStr(fd, 'cf_project_id'),
    project_label: getStr(fd, 'project_label'),
    attendees_text: getStr(fd, 'attendees_text'),
    organizer_name: getStr(fd, 'organizer_name'),
    reminder_minutes:
      reminderParsed !== null && Number.isFinite(reminderParsed) ? reminderParsed : null,
    notes: getStr(fd, 'notes'),
  });
}

async function resolveProjectLabel(
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
  cfProjectId: string | null,
  manualLabel: string,
): Promise<string> {
  if (manualLabel) return manualLabel;
  if (!cfProjectId) return '';
  const { data } = await supabase
    .from('cf_projects')
    .select('code, name')
    .eq('id', cfProjectId)
    .maybeSingle<{ code: string; name: string }>();
  return data ? `${data.code} · ${data.name}` : '';
}

export async function createCalendarEventAction(
  _prev: CalendarActionState,
  formData: FormData,
): Promise<CalendarActionState> {
  const session = await requireCashflowSession({ nextPath: '/calendar' });
  if (!canEncode(session.profile.role)) {
    return { ok: false, error: 'Viewer accounts cannot add calendar events.' };
  }

  const parsed = parseEventFormData(formData);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid event details.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const v = parsed.data;
  const cfProjectId = v.cf_project_id || null;
  const projectLabel = await resolveProjectLabel(supabase, cfProjectId, v.project_label);

  const { data: created, error } = await supabase
    .from('cal_events')
    .insert({
      title: v.title,
      event_type: v.event_type,
      status: v.status,
      priority: v.priority,
      start_date: v.start_date,
      end_date: v.end_date,
      all_day: v.all_day,
      start_time: v.all_day ? null : v.start_time || null,
      end_time: v.all_day ? null : v.end_time || null,
      location: v.location,
      meeting_link: v.meeting_link,
      cf_project_id: cfProjectId,
      project_label: projectLabel,
      attendees_text: v.attendees_text,
      organizer_name: v.organizer_name || session.profile.full_name,
      reminder_minutes: v.reminder_minutes,
      notes: v.notes,
      created_by: session.userId,
    })
    .select('*')
    .single();

  if (error || !created) {
    return {
      ok: false,
      error: error?.message ?? 'Could not save event. Run migration 015_calendar_schema.sql first.',
    };
  }

  await supabase.from('cal_audit_events').insert({
    event_id: created.id,
    actor_id: session.userId,
    action: 'create',
    before_data: null,
    after_data: created,
  });

  revalidateCalendar();
  return {
    ok: true,
    message: `Saved ${created.event_ref} — ${created.title}`,
    eventId: created.id,
    eventRef: created.event_ref,
  };
}

export async function updateCalendarEventAction(
  _prev: CalendarActionState,
  formData: FormData,
): Promise<CalendarActionState> {
  const session = await requireCashflowSession({ nextPath: '/calendar' });
  if (!canEncode(session.profile.role)) {
    return { ok: false, error: 'Viewer accounts cannot edit calendar events.' };
  }

  const eventId = getStr(formData, 'event_id');
  if (!eventId) return { ok: false, error: 'Missing event ID.' };

  const parsed = parseEventFormData(formData);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid event details.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const { data: before } = await supabase
    .from('cal_events')
    .select('*')
    .eq('id', eventId)
    .maybeSingle();
  if (!before) return { ok: false, error: 'Event not found.' };

  const v = parsed.data;
  const cfProjectId = v.cf_project_id || null;
  const projectLabel = await resolveProjectLabel(supabase, cfProjectId, v.project_label);

  const { data: updated, error } = await supabase
    .from('cal_events')
    .update({
      title: v.title,
      event_type: v.event_type,
      status: v.status,
      priority: v.priority,
      start_date: v.start_date,
      end_date: v.end_date,
      all_day: v.all_day,
      start_time: v.all_day ? null : v.start_time || null,
      end_time: v.all_day ? null : v.end_time || null,
      location: v.location,
      meeting_link: v.meeting_link,
      cf_project_id: cfProjectId,
      project_label: projectLabel,
      attendees_text: v.attendees_text,
      organizer_name: v.organizer_name || session.profile.full_name,
      reminder_minutes: v.reminder_minutes,
      notes: v.notes,
    })
    .eq('id', eventId)
    .select('*')
    .single();

  if (error || !updated) {
    return { ok: false, error: error?.message ?? 'Could not update event.' };
  }

  await supabase.from('cal_audit_events').insert({
    event_id: updated.id,
    actor_id: session.userId,
    action: 'update',
    before_data: before,
    after_data: updated,
  });

  revalidateCalendar();
  return {
    ok: true,
    message: `Updated ${updated.event_ref}`,
    eventId: updated.id,
    eventRef: updated.event_ref,
  };
}

export async function setCalendarEventStatusAction(
  eventId: string,
  status: CalendarEventStatus,
): Promise<CalendarActionState> {
  const session = await requireCashflowSession({ nextPath: '/calendar' });
  if (!canEncode(session.profile.role)) {
    return { ok: false, error: 'Viewer accounts cannot update event status.' };
  }

  if (!['scheduled', 'completed', 'postponed', 'cancelled'].includes(status)) {
    return { ok: false, error: 'Invalid status.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const { data: before } = await supabase
    .from('cal_events')
    .select('*')
    .eq('id', eventId)
    .maybeSingle();
  if (!before) return { ok: false, error: 'Event not found.' };

  const { data: updated, error } = await supabase
    .from('cal_events')
    .update({ status })
    .eq('id', eventId)
    .select('*')
    .single();

  if (error || !updated) {
    return { ok: false, error: error?.message ?? 'Could not update event status.' };
  }

  await supabase.from('cal_audit_events').insert({
    event_id: updated.id,
    actor_id: session.userId,
    action: 'status_change',
    before_data: before,
    after_data: updated,
  });

  revalidateCalendar();
  return {
    ok: true,
    message: `${updated.event_ref} marked ${status}`,
    eventId: updated.id,
    eventRef: updated.event_ref,
  };
}

export async function archiveCalendarEventAction(eventId: string): Promise<CalendarActionState> {
  const session = await requireCashflowSession({ nextPath: '/calendar' });
  if (!canEncode(session.profile.role)) {
    return { ok: false, error: 'Viewer accounts cannot archive events.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const { data: before } = await supabase
    .from('cal_events')
    .select('*')
    .eq('id', eventId)
    .maybeSingle();
  if (!before) return { ok: false, error: 'Event not found.' };

  const { data: updated, error } = await supabase
    .from('cal_events')
    .update({
      is_archived: true,
      archived_at: new Date().toISOString(),
      archived_by: session.userId,
    })
    .eq('id', eventId)
    .select('*')
    .single();

  if (error || !updated) {
    return { ok: false, error: error?.message ?? 'Could not archive event.' };
  }

  await supabase.from('cal_audit_events').insert({
    event_id: updated.id,
    actor_id: session.userId,
    action: 'archive',
    before_data: before,
    after_data: updated,
  });

  revalidateCalendar();
  return {
    ok: true,
    message: `Archived ${updated.event_ref} (recoverable)`,
    eventId: updated.id,
    eventRef: updated.event_ref,
  };
}

export async function restoreCalendarEventAction(eventId: string): Promise<CalendarActionState> {
  const session = await requireCashflowSession({ nextPath: '/calendar' });
  if (!isAdmin(session.profile.role)) {
    return { ok: false, error: 'Only admins can restore archived calendar events.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const { data: before } = await supabase
    .from('cal_events')
    .select('*')
    .eq('id', eventId)
    .maybeSingle();
  if (!before) return { ok: false, error: 'Event not found.' };

  const { data: updated, error } = await supabase
    .from('cal_events')
    .update({
      is_archived: false,
      archived_at: null,
      archived_by: null,
    })
    .eq('id', eventId)
    .select('*')
    .single();

  if (error || !updated) {
    return { ok: false, error: error?.message ?? 'Could not restore event.' };
  }

  await supabase.from('cal_audit_events').insert({
    event_id: updated.id,
    actor_id: session.userId,
    action: 'restore',
    before_data: before,
    after_data: updated,
  });

  revalidateCalendar();
  return {
    ok: true,
    message: `Restored ${updated.event_ref}`,
    eventId: updated.id,
    eventRef: updated.event_ref,
  };
}
