'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import {
  addDaysIso,
  CALENDAR_EVENT_TYPES,
  CALENDAR_PRIORITIES,
  CALENDAR_STATUSES,
  eventOccursOnDate,
  eventOverlapsRange,
  formatEventDateRange,
  formatTime12h,
  getEventStatusMeta,
  getEventTypeMeta,
  normalizeTime,
  REMINDER_OPTIONS,
  type CalendarEventRow,
  type CalendarEventStatus,
  type CalendarEventType,
} from '@/domain/calendar';
import {
  archiveCalendarEventAction,
  createCalendarEventAction,
  restoreCalendarEventAction,
  setCalendarEventStatusAction,
  updateCalendarEventAction,
} from './actions';
import styles from './calendar.module.css';

interface ProjectOption {
  id: string;
  code: string;
  name: string;
}

interface CalendarClientProps {
  schemaReady: boolean;
  initialEvents: CalendarEventRow[];
  projects: ProjectOption[];
  todayIso: string;
  currentUserName: string;
  canWrite: boolean;
  isAdmin: boolean;
}

type StatusFilter = 'active' | CalendarEventStatus | 'archived' | 'all';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function parseYearMonth(dateIso: string): { year: number; month: number } {
  const [y, m] = dateIso.split('-').map(Number);
  return { year: y, month: m - 1 }; // 0-indexed month
}

function formatYearMonthParam(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}`;
}

function getMonthRange(year: number, month: number): { start: string; end: string } {
  const start = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const end = `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end };
}

function buildMonthGridDays(year: number, month: number): Array<{ iso: string; day: number; inMonth: boolean }> {
  const firstDow = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const daysInPrev = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];

  for (let i = firstDow - 1; i >= 0; i -= 1) {
    const prevDate = new Date(Date.UTC(year, month - 1, daysInPrev - i));
    cells.push({
      iso: prevDate.toISOString().slice(0, 10),
      day: prevDate.getUTCDate(),
      inMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d += 1) {
    const dt = new Date(Date.UTC(year, month, d));
    cells.push({
      iso: dt.toISOString().slice(0, 10),
      day: d,
      inMonth: true,
    });
  }

  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const need = 7 - remainder;
    for (let d = 1; d <= need; d += 1) {
      const dt = new Date(Date.UTC(year, month + 1, d));
      cells.push({
        iso: dt.toISOString().slice(0, 10),
        day: d,
        inMonth: false,
      });
    }
  }

  return cells;
}

function formatMonthLabel(year: number, month: number): string {
  const dt = new Date(Date.UTC(year, month, 15));
  return new Intl.DateTimeFormat('en-PH', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function formatAgendaDateHeading(dateIso: string): string {
  const dt = new Date(`${dateIso}T12:00:00Z`);
  return new Intl.DateTimeFormat('en-PH', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function CalendarClient({
  schemaReady,
  initialEvents,
  projects,
  todayIso,
  currentUserName,
  canWrite,
  isAdmin,
}: CalendarClientProps) {
  const initialYm = parseYearMonth(todayIso);
  const [viewYear, setViewYear] = useState(initialYm.year);
  const [viewMonth, setViewMonth] = useState(initialYm.month);
  const [viewMode, setViewMode] = useState<'month' | 'agenda'>('month');
  const [typeFilter, setTypeFilter] = useState<'all' | CalendarEventType>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedEvent, setSelectedEvent] = useState<CalendarEventRow | null>(null);
  const [editingEvent, setEditingEvent] = useState<CalendarEventRow | null>(null);
  const [draftDate, setDraftDate] = useState(todayIso);
  const [draftAllDay, setDraftAllDay] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const formDialogRef = useRef<HTMLDialogElement>(null);
  const detailDialogRef = useRef<HTMLDialogElement>(null);

  // Sync selectedEvent after server revalidation
  const activeSelectedEvent = useMemo(() => {
    if (!selectedEvent) return null;
    return initialEvents.find((e) => e.id === selectedEvent.id) ?? selectedEvent;
  }, [initialEvents, selectedEvent]);

  function closeFormModal() {
    formDialogRef.current?.close();
    setFormOpen(false);
  }

  function closeDetailModal() {
    detailDialogRef.current?.close();
    setDetailOpen(false);
  }

  function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const isEdit = Boolean(editingEvent);
    startTransition(async () => {
      const res = isEdit
        ? await updateCalendarEventAction({ ok: false }, formData)
        : await createCalendarEventAction({ ok: false }, formData);
      if (res.ok) {
        closeFormModal();
        setEditingEvent(null);
        setNotice(res.message ?? (isEdit ? 'Event updated.' : 'Event saved.'));
        setActionError(null);
      } else {
        setActionError(res.error ?? 'Could not save event.');
      }
    });
  }

  const monthRange = useMemo(() => getMonthRange(viewYear, viewMonth), [viewYear, viewMonth]);
  const monthParam = formatYearMonthParam(viewYear, viewMonth);
  const gridDays = useMemo(() => buildMonthGridDays(viewYear, viewMonth), [viewYear, viewMonth]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialEvents.filter((event) => {
      if (statusFilter === 'archived') {
        if (!event.is_archived) return false;
      } else if (statusFilter === 'active') {
        if (event.is_archived) return false;
      } else if (statusFilter === 'all') {
        // show all
      } else {
        if (event.is_archived || event.status !== statusFilter) return false;
      }

      if (typeFilter !== 'all' && event.event_type !== typeFilter) return false;

      if (q) {
        const hay = [
          event.event_ref,
          event.title,
          event.event_type,
          event.location,
          event.project_label,
          event.attendees_text,
          event.organizer_name,
          event.notes,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [initialEvents, searchQuery, statusFilter, typeFilter]);

  const monthEvents = useMemo(
    () => filteredEvents.filter((e) => eventOverlapsRange(e, monthRange.start, monthRange.end)),
    [filteredEvents, monthRange],
  );

  // KPI computations (always from non-archived schedule items)
  const kpis = useMemo(() => {
    const active = initialEvents.filter((e) => !e.is_archived);
    const inThisMonth = active.filter((e) => eventOverlapsRange(e, monthRange.start, monthRange.end));
    const weekEnd = addDaysIso(todayIso, 7);
    const next7Days = active.filter(
      (e) => e.status === 'scheduled' && eventOverlapsRange(e, todayIso, weekEnd),
    );
    const meetingsOculars = inThisMonth.filter(
      (e) => e.event_type === 'meeting' || e.event_type === 'ocular' || e.event_type === 'site_visit',
    );
    const trainingsDeadlines = inThisMonth.filter(
      (e) => e.event_type === 'training' || e.event_type === 'deadline' || e.event_type === 'inspection',
    );
    return {
      monthTotal: inThisMonth.length,
      monthCompleted: inThisMonth.filter((e) => e.status === 'completed').length,
      next7Days: next7Days.length,
      meetingsOculars: meetingsOculars.length,
      trainingsDeadlines: trainingsDeadlines.length,
    };
  }, [initialEvents, monthRange, todayIso]);

  // Agenda grouped by start_date (for the visible month, or all filtered when searching)
  const agendaGroups = useMemo(() => {
    const source = searchQuery.trim() ? filteredEvents : monthEvents;
    const map = new Map<string, CalendarEventRow[]>();
    for (const ev of source) {
      const key = ev.start_date;
      const bucket = map.get(key) ?? [];
      bucket.push(ev);
      map.set(key, bucket);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredEvents, monthEvents, searchQuery]);

  function shiftMonth(delta: number) {
    const dt = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(dt.getUTCFullYear());
    setViewMonth(dt.getUTCMonth());
  }

  function jumpToToday() {
    const ym = parseYearMonth(todayIso);
    setViewYear(ym.year);
    setViewMonth(ym.month);
  }

  function openNewEventModal(dateIso: string) {
    if (!canWrite) return;
    setEditingEvent(null);
    setDraftDate(dateIso);
    setDraftAllDay(false);
    setActionError(null);
    setFormKey((k) => k + 1);
    closeDetailModal();
    setFormOpen(true);
    formDialogRef.current?.showModal();
  }

  function openEditEventModal(event: CalendarEventRow) {
    if (!canWrite) return;
    setEditingEvent(event);
    setDraftDate(event.start_date);
    setDraftAllDay(event.all_day);
    setActionError(null);
    setFormKey((k) => k + 1);
    closeDetailModal();
    setFormOpen(true);
    formDialogRef.current?.showModal();
  }

  function openDetailModal(event: CalendarEventRow) {
    setSelectedEvent(event);
    setActionError(null);
    setDetailOpen(true);
    detailDialogRef.current?.showModal();
  }

  function handleStatusChange(eventId: string, nextStatus: CalendarEventStatus) {
    startTransition(async () => {
      const res = await setCalendarEventStatusAction(eventId, nextStatus);
      if (res.ok) {
        setNotice(res.message ?? 'Status updated.');
        setActionError(null);
      } else {
        setActionError(res.error ?? 'Failed to update status.');
      }
    });
  }

  function handleArchive(eventId: string) {
    startTransition(async () => {
      const res = await archiveCalendarEventAction(eventId);
      if (res.ok) {
        closeDetailModal();
        setSelectedEvent(null);
        setNotice(res.message ?? 'Event archived.');
        setActionError(null);
      } else {
        setActionError(res.error ?? 'Failed to archive event.');
      }
    });
  }

  function handleRestore(eventId: string) {
    startTransition(async () => {
      const res = await restoreCalendarEventAction(eventId);
      if (res.ok) {
        closeDetailModal();
        setSelectedEvent(null);
        setNotice(res.message ?? 'Event restored.');
        setActionError(null);
      } else {
        setActionError(res.error ?? 'Failed to restore event.');
      }
    });
  }

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.headRow}>
        <div className={styles.titleGroup}>
          <h1>Company Calendar</h1>
          <p className={styles.subtitle}>
            Schedule and track meetings, site oculars, trainings, inspections, deadlines, and handovers.
          </p>
        </div>

        <div className={styles.headActions}>
          {schemaReady && (
            <a
              href={`/api/calendar/ics?month=${encodeURIComponent(monthParam)}`}
              className={styles.btnSecondary}
            >
              Export .ics
            </a>
          )}
          {canWrite && (
            <button
              type="button"
              className={styles.btnPrimary}
              disabled={!schemaReady}
              onClick={() => openNewEventModal(todayIso)}
            >
              + New event
            </button>
          )}
        </div>
      </div>

      {/* Schema setup banner */}
      {!schemaReady && (
        <div className={styles.setupBanner} role="alert">
          <strong>Database setup required</strong>
          <span>
            Run <code>supabase/migrations/015_calendar_schema.sql</code> in the Supabase SQL Editor to activate persistent calendar storage and row-level security.
          </span>
        </div>
      )}

      {/* Read-only notice for viewer role */}
      {!canWrite && (
        <div className={styles.setupBanner} role="status">
          <strong>View-only access</strong>
          <span>
            Your account can view and export schedule items. Ask an admin to upgrade your role to add or edit events.
          </span>
        </div>
      )}

      {notice && (
        <div className={styles.noticeBanner} role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notification">
            ×
          </button>
        </div>
      )}

      {actionError && !formOpen && !detailOpen && (
        <div className={styles.errorBanner} role="alert">
          {actionError}
        </div>
      )}

      {/* KPI Strip */}
      <section className={styles.kpiGrid} aria-label="Calendar summary">
        <div className={`${styles.kpiCard} ${styles.kpiCardDark}`}>
          <span className={styles.kpiLabel}>{formatMonthLabel(viewYear, viewMonth)}</span>
          <span className={styles.kpiValue}>{kpis.monthTotal}</span>
          <span className={styles.kpiHint}>
            {kpis.monthCompleted} completed this month
          </span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Next 7 Days</span>
          <span className={styles.kpiValue}>{kpis.next7Days}</span>
          <span className={styles.kpiHint}>Upcoming scheduled items</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Meetings &amp; Oculars</span>
          <span className={styles.kpiValue}>{kpis.meetingsOculars}</span>
          <span className={styles.kpiHint}>Client meetings &amp; site visits</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Trainings &amp; Deadlines</span>
          <span className={styles.kpiValue}>{kpis.trainingsDeadlines}</span>
          <span className={styles.kpiHint}>Trainings, inspections &amp; dues</span>
        </div>
      </section>

      {/* Main Calendar / Agenda Panel */}
      <section className={styles.panel} aria-label="Schedule workspace">
        <div className={styles.toolbar}>
          <div className={styles.monthNav}>
            <button
              type="button"
              className={styles.navIconBtn}
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
            >
              ‹
            </button>
            <h2 className={styles.monthTitle}>{formatMonthLabel(viewYear, viewMonth)}</h2>
            <button
              type="button"
              className={styles.navIconBtn}
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
            >
              ›
            </button>
            <button type="button" className={styles.todayBtn} onClick={jumpToToday}>
              Today
            </button>
          </div>

          <div className={styles.toolbarRight}>
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Search event, location, project…"
              aria-label="Search calendar events"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <select
              className={styles.statusSelect}
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            >
              <option value="active">Active (not archived)</option>
              <option value="scheduled">Scheduled</option>
              <option value="completed">Completed</option>
              <option value="postponed">Postponed</option>
              <option value="cancelled">Cancelled</option>
              <option value="archived">Archived</option>
              <option value="all">All records</option>
            </select>
            <div className={styles.viewSwitch} role="group" aria-label="Calendar display view">
              <button
                type="button"
                className={`${styles.viewBtn} ${viewMode === 'month' ? styles.viewBtnActive : ''}`}
                aria-pressed={viewMode === 'month'}
                onClick={() => setViewMode('month')}
              >
                Month
              </button>
              <button
                type="button"
                className={`${styles.viewBtn} ${viewMode === 'agenda' ? styles.viewBtnActive : ''}`}
                aria-pressed={viewMode === 'agenda'}
                onClick={() => setViewMode('agenda')}
              >
                Agenda
              </button>
            </div>
          </div>
        </div>

        {/* Category Filter Chips */}
        <div className={styles.filterChips} role="group" aria-label="Filter by event category">
          <button
            type="button"
            className={`${styles.chip} ${typeFilter === 'all' ? styles.chipActive : ''}`}
            aria-pressed={typeFilter === 'all'}
            onClick={() => setTypeFilter('all')}
          >
            All types
          </button>
          {CALENDAR_EVENT_TYPES.map((type) => {
            const active = typeFilter === type.id;
            return (
              <button
                key={type.id}
                type="button"
                className={`${styles.chip} ${active ? styles.chipActive : ''}`}
                aria-pressed={active}
                onClick={() => setTypeFilter(active ? 'all' : type.id)}
              >
                <span
                  className={styles.chipDot}
                  style={{ background: active ? '#e5bd6e' : type.fg }}
                  aria-hidden="true"
                />
                {type.shortLabel}
              </button>
            );
          })}
        </div>

        {viewMode === 'month' ? (
          <div className={styles.gridScroll}>
            <div className={styles.calendarGrid} role="grid" aria-label={formatMonthLabel(viewYear, viewMonth)}>
              {WEEKDAYS.map((dayName) => (
                <div key={dayName} className={styles.weekdayCell} role="columnheader">
                  {dayName}
                </div>
              ))}

              {gridDays.map((cell) => {
                const isToday = cell.iso === todayIso;
                const dayEvents = filteredEvents.filter((ev) => eventOccursOnDate(ev, cell.iso));
                const visible = dayEvents.slice(0, 3);
                const overflow = dayEvents.length - visible.length;

                return (
                  <div
                    key={cell.iso}
                    role="gridcell"
                    className={`${styles.dayCell} ${!cell.inMonth ? styles.dayCellMuted : ''} ${
                      isToday ? styles.dayCellToday : ''
                    }`}
                  >
                    <div className={styles.dayHeader}>
                      <button
                        type="button"
                        className={`${styles.dayNumberBtn} ${isToday ? styles.dayNumberToday : ''}`}
                        aria-label={`View ${cell.iso}`}
                        onClick={() => {
                          if (dayEvents.length === 1) {
                            openDetailModal(dayEvents[0]);
                          } else if (dayEvents.length > 1) {
                            setViewMode('agenda');
                          } else if (canWrite && schemaReady) {
                            openNewEventModal(cell.iso);
                          }
                        }}
                      >
                        {cell.day}
                      </button>
                      {canWrite && schemaReady && (
                        <button
                          type="button"
                          className={styles.dayAddBtn}
                          aria-label={`Add event on ${cell.iso}`}
                          title={`Add event on ${cell.iso}`}
                          onClick={() => openNewEventModal(cell.iso)}
                        >
                          +
                        </button>
                      )}
                    </div>

                    {visible.map((event) => {
                      const typeMeta = getEventTypeMeta(event.event_type);
                      return (
                        <button
                          key={`${cell.iso}-${event.id}`}
                          type="button"
                          className={`${styles.eventPill} ${
                            event.status === 'cancelled' ? styles.eventPillCancelled : ''
                          }`}
                          style={{
                            background: typeMeta.bg,
                            color: typeMeta.fg,
                            borderColor: typeMeta.border,
                          }}
                          onClick={() => openDetailModal(event)}
                          title={`${event.title} (${typeMeta.label})`}
                        >
                          <span className={styles.eventPillTitle}>{event.title}</span>
                          {!event.all_day && event.start_time && event.start_date === cell.iso && (
                            <span className={styles.eventPillTime}>{formatTime12h(event.start_time)}</span>
                          )}
                        </button>
                      );
                    })}

                    {overflow > 0 && (
                      <button
                        type="button"
                        className={styles.moreCount}
                        onClick={() => setViewMode('agenda')}
                      >
                        +{overflow} more
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : agendaGroups.length === 0 ? (
          <div className={styles.emptyState}>
            <h2>No scheduled events</h2>
            <p>
              {schemaReady
                ? 'No meetings, oculars, trainings, or deadlines match your current filter. Click below to record your first entry.'
                : 'Apply migration 015_calendar_schema.sql in Supabase to start recording events.'}
            </p>
            {canWrite && schemaReady && (
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => openNewEventModal(todayIso)}
              >
                + Record first event
              </button>
            )}
          </div>
        ) : (
          <div className={styles.agendaList}>
            {agendaGroups.map(([dateIso, groupEvents]) => (
              <div key={dateIso} className={styles.agendaGroup}>
                <div className={styles.agendaDateHeading}>
                  <span>{formatAgendaDateHeading(dateIso)}</span>
                  {dateIso === todayIso && <span className={styles.todayBadge}>Today</span>}
                </div>
                {groupEvents.map((event) => {
                  const typeMeta = getEventTypeMeta(event.event_type);
                  const statusMeta = getEventStatusMeta(event.status);
                  return (
                    <button
                      key={event.id}
                      type="button"
                      className={styles.agendaCard}
                      onClick={() => openDetailModal(event)}
                    >
                      <span
                        className={styles.agendaAccent}
                        style={{ background: typeMeta.fg }}
                        aria-hidden="true"
                      />
                      <span className={styles.agendaMain}>
                        <span className={styles.agendaMetaRow}>
                          <span
                            className={styles.badge}
                            style={{ background: typeMeta.bg, color: typeMeta.fg }}
                          >
                            {typeMeta.label}
                          </span>
                          <span
                            className={styles.badge}
                            style={{ background: statusMeta.bg, color: statusMeta.fg }}
                          >
                            {statusMeta.label}
                          </span>
                          <span className={styles.refCode}>{event.event_ref}</span>
                          {event.priority === 'urgent' || event.priority === 'high' ? (
                            <span
                              className={styles.badge}
                              style={{ background: '#fdecec', color: '#a12e2e' }}
                            >
                              {event.priority.toUpperCase()}
                            </span>
                          ) : null}
                        </span>
                        <span className={styles.agendaTitle}>{event.title}</span>
                        <span className={styles.agendaDetails}>
                          <span>{formatEventDateRange(event)}</span>
                          {event.location ? <span>📍 {event.location}</span> : null}
                          {event.project_label ? <span>🏗 {event.project_label}</span> : null}
                          {event.attendees_text ? <span>👥 {event.attendees_text}</span> : null}
                        </span>
                        {event.notes ? <span className={styles.agendaNotes}>{event.notes}</span> : null}
                      </span>
                      <span className={styles.agendaSide}>
                        <span className={styles.btnSecondary}>Details ›</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Event Detail Modal */}
      <dialog
        ref={detailDialogRef}
        className={styles.dialog}
        aria-labelledby="detail-event-title"
        onClose={() => setDetailOpen(false)}
      >
        {activeSelectedEvent && (() => {
          const typeMeta = getEventTypeMeta(activeSelectedEvent.event_type);
          const statusMeta = getEventStatusMeta(activeSelectedEvent.status);
          return (
            <>
              <div className={styles.dialogHead}>
                <h2 id="detail-event-title">{activeSelectedEvent.title}</h2>
                <button
                  type="button"
                  className={styles.dialogClose}
                  aria-label="Close event details"
                  onClick={closeDetailModal}
                >
                  ×
                </button>
              </div>
              <div className={styles.dialogBody}>
                {actionError && <div className={styles.errorBanner}>{actionError}</div>}

                <div className={styles.agendaMetaRow}>
                  <span className={styles.badge} style={{ background: typeMeta.bg, color: typeMeta.fg }}>
                    {typeMeta.label}
                  </span>
                  <span className={styles.badge} style={{ background: statusMeta.bg, color: statusMeta.fg }}>
                    {statusMeta.label}
                  </span>
                  <span className={styles.refCode}>{activeSelectedEvent.event_ref}</span>
                  <span className={styles.refCode}>Priority: {activeSelectedEvent.priority}</span>
                </div>

                <div className={styles.detailGrid}>
                  <div className={`${styles.detailBox} ${styles.detailBoxFull}`}>
                    <span className={styles.detailBoxLabel}>Schedule</span>
                    <span className={styles.detailBoxValue}>
                      {formatEventDateRange(activeSelectedEvent)}
                    </span>
                  </div>

                  {activeSelectedEvent.location && (
                    <div className={styles.detailBox}>
                      <span className={styles.detailBoxLabel}>Location</span>
                      <span className={styles.detailBoxValue}>{activeSelectedEvent.location}</span>
                    </div>
                  )}

                  {activeSelectedEvent.project_label && (
                    <div className={styles.detailBox}>
                      <span className={styles.detailBoxLabel}>Linked Project</span>
                      <span className={styles.detailBoxValue}>{activeSelectedEvent.project_label}</span>
                    </div>
                  )}

                  {activeSelectedEvent.organizer_name && (
                    <div className={styles.detailBox}>
                      <span className={styles.detailBoxLabel}>Organizer</span>
                      <span className={styles.detailBoxValue}>{activeSelectedEvent.organizer_name}</span>
                    </div>
                  )}

                  {activeSelectedEvent.attendees_text && (
                    <div className={styles.detailBox}>
                      <span className={styles.detailBoxLabel}>Attendees</span>
                      <span className={styles.detailBoxValue}>{activeSelectedEvent.attendees_text}</span>
                    </div>
                  )}

                  {activeSelectedEvent.meeting_link && (
                    <div className={`${styles.detailBox} ${styles.detailBoxFull}`}>
                      <span className={styles.detailBoxLabel}>Online Meeting Link</span>
                      <a
                        href={activeSelectedEvent.meeting_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`${styles.detailBoxValue} ${styles.detailBoxLink}`}
                      >
                        {activeSelectedEvent.meeting_link}
                      </a>
                    </div>
                  )}

                  {activeSelectedEvent.notes && (
                    <div className={`${styles.detailBox} ${styles.detailBoxFull}`}>
                      <span className={styles.detailBoxLabel}>Notes &amp; Agenda</span>
                      <span className={styles.detailBoxValue} style={{ fontWeight: 400 }}>
                        {activeSelectedEvent.notes}
                      </span>
                    </div>
                  )}
                </div>

                {canWrite && !activeSelectedEvent.is_archived && (
                  <div className={styles.statusActionsRow}>
                    {activeSelectedEvent.status !== 'completed' && (
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        disabled={isPending}
                        onClick={() => handleStatusChange(activeSelectedEvent.id, 'completed')}
                      >
                        Mark Completed
                      </button>
                    )}
                    {activeSelectedEvent.status !== 'postponed' && (
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        disabled={isPending}
                        onClick={() => handleStatusChange(activeSelectedEvent.id, 'postponed')}
                      >
                        Postpone
                      </button>
                    )}
                    {activeSelectedEvent.status !== 'cancelled' && (
                      <button
                        type="button"
                        className={styles.btnDanger}
                        disabled={isPending}
                        onClick={() => handleStatusChange(activeSelectedEvent.id, 'cancelled')}
                      >
                        Cancel Event
                      </button>
                    )}
                    {activeSelectedEvent.status !== 'scheduled' && (
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        disabled={isPending}
                        onClick={() => handleStatusChange(activeSelectedEvent.id, 'scheduled')}
                      >
                        Reopen Scheduled
                      </button>
                    )}
                  </div>
                )}

                <div className={styles.dialogFoot}>
                  <a
                    href={`/api/calendar/ics?id=${encodeURIComponent(activeSelectedEvent.id)}`}
                    className={styles.btnSecondary}
                  >
                    Download .ics
                  </a>
                  {canWrite && !activeSelectedEvent.is_archived && (
                    <>
                      <button
                        type="button"
                        className={styles.btnDanger}
                        disabled={isPending}
                        onClick={() => handleArchive(activeSelectedEvent.id)}
                      >
                        Archive
                      </button>
                      <button
                        type="button"
                        className={styles.btnPrimary}
                        onClick={() => openEditEventModal(activeSelectedEvent)}
                      >
                        Edit Event
                      </button>
                    </>
                  )}
                  {isAdmin && activeSelectedEvent.is_archived && (
                    <button
                      type="button"
                      className={styles.btnPrimary}
                      disabled={isPending}
                      onClick={() => handleRestore(activeSelectedEvent.id)}
                    >
                      Restore Event
                    </button>
                  )}
                </div>
              </div>
            </>
          );
        })()}
      </dialog>

      {/* Create / Edit Event Modal */}
      <dialog
        ref={formDialogRef}
        className={styles.dialog}
        aria-labelledby="form-event-title"
        onClose={() => setFormOpen(false)}
      >
        <div className={styles.dialogHead}>
          <h2 id="form-event-title">
            {editingEvent ? `Edit ${editingEvent.event_ref}` : 'New Calendar Event'}
          </h2>
          <button
            type="button"
            className={styles.dialogClose}
            aria-label="Close event form"
            onClick={closeFormModal}
          >
            ×
          </button>
        </div>

        <form key={formKey} onSubmit={handleFormSubmit} className={styles.dialogBody}>
          {actionError && <div className={styles.errorBanner}>{actionError}</div>}
          {editingEvent && <input type="hidden" name="event_id" value={editingEvent.id} />}

          <div className={styles.formGrid}>
            <div className={`${styles.field} ${styles.fieldFull}`}>
              <label htmlFor="cal-title">Event Title *</label>
              <input
                id="cal-title"
                name="title"
                type="text"
                required
                minLength={2}
                maxLength={200}
                defaultValue={editingEvent?.title ?? ''}
                placeholder="e.g. Solar Training — Mayatech Solar PV Academy"
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="cal-type">Event Type *</label>
              <select
                id="cal-type"
                name="event_type"
                defaultValue={editingEvent?.event_type ?? 'meeting'}
              >
                {CALENDAR_EVENT_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor="cal-priority">Priority</label>
              <select
                id="cal-priority"
                name="priority"
                defaultValue={editingEvent?.priority ?? 'normal'}
              >
                {CALENDAR_PRIORITIES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor="cal-start-date">Start Date *</label>
              <input
                id="cal-start-date"
                name="start_date"
                type="date"
                required
                defaultValue={editingEvent?.start_date ?? draftDate}
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="cal-end-date">End Date *</label>
              <input
                id="cal-end-date"
                name="end_date"
                type="date"
                required
                defaultValue={editingEvent?.end_date ?? draftDate}
              />
            </div>

            <div className={`${styles.field} ${styles.fieldFull}`}>
              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  name="all_day"
                  checked={draftAllDay}
                  onChange={(e) => setDraftAllDay(e.target.checked)}
                />
                All-day event
              </label>
            </div>

            {!draftAllDay && (
              <>
                <div className={styles.field}>
                  <label htmlFor="cal-start-time">Start Time</label>
                  <input
                    id="cal-start-time"
                    name="start_time"
                    type="time"
                    defaultValue={normalizeTime(editingEvent?.start_time) ?? '09:00'}
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="cal-end-time">End Time</label>
                  <input
                    id="cal-end-time"
                    name="end_time"
                    type="time"
                    defaultValue={normalizeTime(editingEvent?.end_time) ?? '10:00'}
                  />
                </div>
              </>
            )}

            <div className={styles.field}>
              <label htmlFor="cal-status">Status</label>
              <select
                id="cal-status"
                name="status"
                defaultValue={editingEvent?.status ?? 'scheduled'}
              >
                {CALENDAR_STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor="cal-reminder">Reminder</label>
              <select
                id="cal-reminder"
                name="reminder_minutes"
                defaultValue={
                  editingEvent?.reminder_minutes !== null &&
                  editingEvent?.reminder_minutes !== undefined
                    ? String(editingEvent.reminder_minutes)
                    : '60'
                }
              >
                {REMINDER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className={`${styles.field} ${styles.fieldFull}`}>
              <label htmlFor="cal-location">Location / Venue / Site Address</label>
              <input
                id="cal-location"
                name="location"
                type="text"
                maxLength={240}
                defaultValue={editingEvent?.location ?? ''}
                placeholder="e.g. Avida Settings Nuvali, Dasmariñas Office, or Online"
              />
            </div>

            <div className={`${styles.field} ${styles.fieldFull}`}>
              <label htmlFor="cal-link">Online Meeting Link (optional)</label>
              <input
                id="cal-link"
                name="meeting_link"
                type="url"
                maxLength={500}
                defaultValue={editingEvent?.meeting_link ?? ''}
                placeholder="https://meet.google.com/..."
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="cal-project">Linked Project (optional)</label>
              <select
                id="cal-project"
                name="cf_project_id"
                defaultValue={editingEvent?.cf_project_id ?? ''}
              >
                <option value="">None / General Company</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor="cal-organizer">Organizer</label>
              <input
                id="cal-organizer"
                name="organizer_name"
                type="text"
                maxLength={120}
                defaultValue={editingEvent?.organizer_name || currentUserName}
              />
            </div>

            <div className={`${styles.field} ${styles.fieldFull}`}>
              <label htmlFor="cal-attendees">Attendees / Team / Client Names</label>
              <input
                id="cal-attendees"
                name="attendees_text"
                type="text"
                maxLength={500}
                defaultValue={editingEvent?.attendees_text ?? ''}
                placeholder="e.g. Engr. Martin, Carl Vincent, Client"
              />
            </div>

            <div className={`${styles.field} ${styles.fieldFull}`}>
              <label htmlFor="cal-notes">Notes, Agenda &amp; Requirements</label>
              <textarea
                id="cal-notes"
                name="notes"
                maxLength={2000}
                defaultValue={editingEvent?.notes ?? ''}
                placeholder="Key agenda points, documents to bring, parking/gate pass details…"
              />
            </div>
          </div>

          <div className={styles.dialogFoot}>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={closeFormModal}
            >
              Cancel
            </button>
            <button type="submit" className={styles.btnPrimary} disabled={isPending}>
              {isPending
                ? 'Saving…'
                : editingEvent
                  ? 'Save Changes'
                  : 'Save Event'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
