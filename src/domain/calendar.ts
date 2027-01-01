import { z } from 'zod';

export type CalendarEventType =
  | 'meeting'
  | 'ocular'
  | 'training'
  | 'inspection'
  | 'deadline'
  | 'handover'
  | 'site_visit'
  | 'other';

export type CalendarEventStatus = 'scheduled' | 'completed' | 'postponed' | 'cancelled';

export type CalendarEventPriority = 'low' | 'normal' | 'high' | 'urgent';

export type CalendarEventRow = {
  id: string;
  event_ref: string;
  title: string;
  event_type: CalendarEventType;
  status: CalendarEventStatus;
  priority: CalendarEventPriority;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  all_day: boolean;
  start_time: string | null; // HH:MM or HH:MM:SS
  end_time: string | null;
  location: string;
  meeting_link: string;
  cf_project_id: string | null;
  project_label: string;
  attendees_text: string;
  organizer_name: string;
  reminder_minutes: number | null;
  notes: string;
  is_archived: boolean;
  archived_at: string | null;
  archived_by: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export const CALENDAR_EVENT_TYPES: Array<{
  id: CalendarEventType;
  label: string;
  shortLabel: string;
  bg: string;
  fg: string;
  border: string;
}> = [
  { id: 'meeting', label: 'Meeting', shortLabel: 'Meeting', bg: '#eaeeff', fg: '#334d99', border: '#c7d2fe' },
  { id: 'ocular', label: 'Site Ocular', shortLabel: 'Ocular', bg: '#fdf0d4', fg: '#8f5a06', border: '#f2d393' },
  { id: 'training', label: 'Training / Seminar', shortLabel: 'Training', bg: '#f1eafb', fg: '#6b429c', border: '#dcc9f4' },
  { id: 'inspection', label: 'Inspection', shortLabel: 'Inspection', bg: '#e1f2f3', fg: '#15606e', border: '#b8dfe3' },
  { id: 'deadline', label: 'Deadline', shortLabel: 'Deadline', bg: '#fdecec', fg: '#a12e2e', border: '#f5c2c2' },
  { id: 'handover', label: 'Turnover / Handover', shortLabel: 'Handover', bg: '#e5f3eb', fg: '#1f6a4f', border: '#b8dfc9' },
  { id: 'site_visit', label: 'Site Visit', shortLabel: 'Site Visit', bg: '#fcece0', fg: '#9a4d1e', border: '#f2ccb0' },
  { id: 'other', label: 'Other', shortLabel: 'Other', bg: '#eceee9', fg: '#494c46', border: '#d2d5cd' },
];

export const CALENDAR_STATUSES: Array<{
  id: CalendarEventStatus;
  label: string;
  bg: string;
  fg: string;
}> = [
  { id: 'scheduled', label: 'Scheduled', bg: '#eaeeff', fg: '#334d99' },
  { id: 'completed', label: 'Completed', bg: '#e5f3eb', fg: '#1f6a4f' },
  { id: 'postponed', label: 'Postponed', bg: '#fdf0d4', fg: '#8f5a06' },
  { id: 'cancelled', label: 'Cancelled', bg: '#fdecec', fg: '#a12e2e' },
];

export const CALENDAR_PRIORITIES: Array<{
  id: CalendarEventPriority;
  label: string;
}> = [
  { id: 'low', label: 'Low' },
  { id: 'normal', label: 'Normal' },
  { id: 'high', label: 'High' },
  { id: 'urgent', label: 'Urgent' },
];

export const REMINDER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'No reminder' },
  { value: '15', label: '15 minutes before' },
  { value: '30', label: '30 minutes before' },
  { value: '60', label: '1 hour before' },
  { value: '180', label: '3 hours before' },
  { value: '1440', label: '1 day before' },
  { value: '2880', label: '2 days before' },
];

export function getEventTypeMeta(type: CalendarEventType) {
  return CALENDAR_EVENT_TYPES.find((t) => t.id === type) ?? CALENDAR_EVENT_TYPES[0];
}

export function getEventStatusMeta(status: CalendarEventStatus) {
  return CALENDAR_STATUSES.find((s) => s.id === status) ?? CALENDAR_STATUSES[0];
}

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^\d{2}:\d{2}(:\d{2})?$/;

export const calendarEventSchema = z
  .object({
    title: z.string().trim().min(2, 'Enter a title (at least 2 characters).').max(200),
    event_type: z.enum([
      'meeting',
      'ocular',
      'training',
      'inspection',
      'deadline',
      'handover',
      'site_visit',
      'other',
    ]),
    status: z.enum(['scheduled', 'completed', 'postponed', 'cancelled']).default('scheduled'),
    priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
    start_date: z.string().regex(isoDateRegex, 'Choose a valid start date.'),
    end_date: z.string().regex(isoDateRegex, 'Choose a valid end date.'),
    all_day: z.boolean().default(false),
    start_time: z.string().optional().default(''),
    end_time: z.string().optional().default(''),
    location: z.string().trim().max(240).optional().default(''),
    meeting_link: z
      .string()
      .trim()
      .max(500)
      .optional()
      .default('')
      .refine((v) => !v || /^https?:\/\//i.test(v), {
        message: 'Meeting link must start with https:// or http://',
      }),
    cf_project_id: z.string().uuid().or(z.literal('')).optional().default(''),
    project_label: z.string().trim().max(160).optional().default(''),
    attendees_text: z.string().trim().max(500).optional().default(''),
    organizer_name: z.string().trim().max(120).optional().default(''),
    reminder_minutes: z
      .number()
      .int()
      .min(0)
      .max(43200)
      .nullable()
      .optional()
      .default(null),
    notes: z.string().trim().max(2000).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.end_date < data.start_date) {
      ctx.addIssue({
        code: 'custom',
        path: ['end_date'],
        message: 'End date cannot be earlier than start date.',
      });
    }
    if (!data.all_day) {
      if (data.start_time && !timeRegex.test(data.start_time)) {
        ctx.addIssue({
          code: 'custom',
          path: ['start_time'],
          message: 'Enter a valid start time.',
        });
      }
      if (data.end_time && !timeRegex.test(data.end_time)) {
        ctx.addIssue({
          code: 'custom',
          path: ['end_time'],
          message: 'Enter a valid end time.',
        });
      }
      if (
        data.start_date === data.end_date &&
        data.start_time &&
        data.end_time &&
        data.end_time.slice(0, 5) < data.start_time.slice(0, 5)
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['end_time'],
          message: 'End time cannot be earlier than start time.',
        });
      }
    }
  });

export function normalizeTime(time: string | null | undefined): string | null {
  if (!time) return null;
  const trimmed = time.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 5);
}

export function formatTime12h(time: string | null | undefined): string {
  const norm = normalizeTime(time);
  if (!norm) return '';
  const [hStr, mStr] = norm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return norm;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatEventDateRange(event: Pick<CalendarEventRow, 'start_date' | 'end_date' | 'all_day' | 'start_time' | 'end_time'>): string {
  const start = new Date(`${event.start_date}T12:00:00Z`);
  const end = new Date(`${event.end_date}T12:00:00Z`);
  const fmt = new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const fmtNoYear = new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

  if (event.start_date === event.end_date) {
    const dayText = fmt.format(start);
    if (event.all_day) return `${dayText} · All day`;
    const sTime = formatTime12h(event.start_time);
    const eTime = formatTime12h(event.end_time);
    if (sTime && eTime) return `${dayText} · ${sTime} – ${eTime}`;
    if (sTime) return `${dayText} · ${sTime}`;
    return dayText;
  }

  const sameYear = event.start_date.slice(0, 4) === event.end_date.slice(0, 4);
  const rangeText = sameYear
    ? `${fmtNoYear.format(start)} – ${fmt.format(end)}`
    : `${fmt.format(start)} – ${fmt.format(end)}`;
  if (event.all_day) return `${rangeText} · All day`;
  const sTime = formatTime12h(event.start_time);
  return sTime ? `${rangeText} · Starts ${sTime}` : rangeText;
}

export function addDaysIso(dateIso: string, deltaDays: number): string {
  const dt = new Date(`${dateIso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function eventOccursOnDate(event: Pick<CalendarEventRow, 'start_date' | 'end_date'>, dateIso: string): boolean {
  return event.start_date <= dateIso && dateIso <= event.end_date;
}

export function eventOverlapsRange(
  event: Pick<CalendarEventRow, 'start_date' | 'end_date'>,
  rangeStart: string,
  rangeEnd: string,
): boolean {
  return event.start_date <= rangeEnd && event.end_date >= rangeStart;
}

function escapeIcsText(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('\r\n', '\\n')
    .replaceAll('\n', '\\n')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,');
}

function toIcsCompactDate(dateIso: string): string {
  return dateIso.replaceAll('-', '');
}

function toIcsFloatingDateTime(dateIso: string, time: string): string {
  const clean = normalizeTime(time) ?? '09:00';
  return `${toIcsCompactDate(dateIso)}T${clean.replace(':', '')}00`;
}

function toIcsUtcStamp(date = new Date()): string {
  return date.toISOString().replace(/[:-]|\.\d{3}/g, '');
}

/**
 * Generates an RFC 5545 compliant .ics calendar file compatible with
 * Google Calendar, Apple Calendar, and Microsoft Outlook (Asia/Manila).
 */
export function buildIcsFeed(
  events: CalendarEventRow[],
  calendarName = 'Prime Stallion Calendar',
): string {
  const dtStamp = toIcsUtcStamp();
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Prime Stallion Construction and Development Inc.//Internal Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    'X-WR-TIMEZONE:Asia/Manila',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Manila',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0800',
    'TZOFFSETTO:+0800',
    'TZNAME:PST',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  for (const event of events) {
    const typeMeta = getEventTypeMeta(event.event_type);
    const statusMap: Record<CalendarEventStatus, string> = {
      scheduled: 'CONFIRMED',
      completed: 'CONFIRMED',
      postponed: 'TENTATIVE',
      cancelled: 'CANCELLED',
    };

    const descParts: string[] = [`Ref: ${event.event_ref}`, `Type: ${typeMeta.label}`, `Status: ${event.status}`];
    if (event.project_label) descParts.push(`Project: ${event.project_label}`);
    if (event.organizer_name) descParts.push(`Organizer: ${event.organizer_name}`);
    if (event.attendees_text) descParts.push(`Attendees: ${event.attendees_text}`);
    if (event.meeting_link) descParts.push(`Meeting Link: ${event.meeting_link}`);
    if (event.notes) descParts.push(`\n${event.notes}`);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${event.id}@primestallion.internal`);
    lines.push(`DTSTAMP:${dtStamp}`);

    if (event.all_day || !event.start_time) {
      const exclusiveEnd = addDaysIso(event.end_date, 1);
      lines.push(`DTSTART;VALUE=DATE:${toIcsCompactDate(event.start_date)}`);
      lines.push(`DTEND;VALUE=DATE:${toIcsCompactDate(exclusiveEnd)}`);
    } else {
      const startTime = normalizeTime(event.start_time) ?? '09:00';
      const endTime = normalizeTime(event.end_time) ?? (event.start_date === event.end_date ? startTime : '17:00');
      lines.push(`DTSTART;TZID=Asia/Manila:${toIcsFloatingDateTime(event.start_date, startTime)}`);
      lines.push(`DTEND;TZID=Asia/Manila:${toIcsFloatingDateTime(event.end_date, endTime)}`);
    }

    lines.push(`SUMMARY:${escapeIcsText(`[${typeMeta.shortLabel}] ${event.title}`)}`);
    lines.push(`STATUS:${statusMap[event.status]}`);
    lines.push(`CATEGORIES:${escapeIcsText(typeMeta.label)}`);
    if (event.location) {
      lines.push(`LOCATION:${escapeIcsText(event.location)}`);
    }
    if (event.meeting_link) {
      lines.push(`URL:${event.meeting_link}`);
    }
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);

    if (event.reminder_minutes !== null && event.reminder_minutes >= 0) {
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeIcsText(event.title)}`);
      lines.push(`TRIGGER:-PT${event.reminder_minutes}M`);
      lines.push('END:VALARM');
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
