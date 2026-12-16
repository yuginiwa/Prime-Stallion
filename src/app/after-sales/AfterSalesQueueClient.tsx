'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  CASE_STATUS_LABELS,
  PRIORITY_LABELS,
  computeFirstVisitResolution,
} from '@/domain/client-care';
import {
  acknowledgeUrgentCaseAction,
  submitServiceRequestAction,
  type ClientCareActionState,
} from '@/lib/client-care/actions';
import type { ClientCareDataset } from '@/lib/client-care/dal';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: ClientCareActionState = { ok: false };

type QueueFilter =
  | 'needs_action'
  | 'urgent'
  | 'coverage_review'
  | 'awaiting_confirm'
  | 'repeat'
  | 'all';

export function AfterSalesQueueClient({
  role,
  dataset,
  todayIso,
  initialProject = '',
}: {
  role: UserRole;
  dataset: ClientCareDataset;
  todayIso: string;
  initialProject?: string;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [queue, setQueue] = useState<QueueFilter>('needs_action');
  const [projectFilter, setProjectFilter] = useState(initialProject);
  const [search, setSearch] = useState('');
  const [showWalkIn, setShowWalkIn] = useState(false);

  const [ackState, ackAction, ackPending] = useActionState(
    acknowledgeUrgentCaseAction,
    INIT_STATE,
  );
  const [newState, newAction, newPending] = useActionState(
    submitServiceRequestAction,
    INIT_STATE,
  );

  const urgentUnack = dataset.cases.filter(
    (c) => c.is_urgent && !c.urgent_acknowledged_at && c.status !== 'closed',
  );
  const activeCases = dataset.cases.filter(
    (c) => c.status !== 'closed' && c.status !== 'closed_unconfirmed',
  );
  const visitsToday = dataset.workOrders.filter(
    (w) => w.slot_date === todayIso && ['proposed', 'confirmed'].includes(w.appointment_status),
  );
  const unconfirmedClosed = dataset.cases.filter((c) => c.status === 'closed_unconfirmed');

  const fvr = computeFirstVisitResolution(
    dataset.cases
      .filter((c) => c.status === 'closed')
      .map((c) => ({
        completedVisitsCount: dataset.workOrders.filter(
          (w) => w.case_id === c.id && w.appointment_status === 'completed',
        ).length,
        observationWindowComplete: true,
        hadRecurrenceInWindow: Boolean(c.recurrence_of_case_id),
        confirmedClientResolution: c.client_resolution_status === 'resolved',
      })),
  );

  const issuesByCase = new Map<string, typeof dataset.issues>();
  for (const iss of dataset.issues) {
    const arr = issuesByCase.get(iss.case_id) ?? [];
    arr.push(iss);
    issuesByCase.set(iss.case_id, arr);
  }

  const visibleCases = dataset.cases.filter((c) => {
    if (projectFilter && c.project_code !== projectFilter && c.cf_project_id !== projectFilter) {
      return false;
    }
    if (queue === 'needs_action' && (c.status === 'closed' || c.status === 'closed_unconfirmed')) {
      return false;
    }
    if (queue === 'urgent' && !c.is_urgent) return false;
    if (queue === 'coverage_review') {
      const iss = issuesByCase.get(c.id) ?? [];
      if (!iss.some((i) => i.coverage_outcome === 'under_review' || i.coverage_outcome === 'disputed')) {
        return false;
      }
    }
    if (queue === 'awaiting_confirm' && c.status !== 'please_confirm') return false;
    if (queue === 'repeat' && !c.recurrence_of_case_id && c.status !== 'reopened') return false;

    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return `${c.case_ref} ${c.project_code} ${c.project_name} ${c.unit_label} ${c.room_area} ${c.title} ${c.coordinator_name}`
      .toLowerCase()
      .includes(q);
  });

  const projectCodes = Array.from(
    new Set([
      ...dataset.projects.map((p) => p.code),
      ...dataset.cases.map((c) => c.project_code),
    ]),
  ).sort();

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Warranty &amp; After-Sales queue</h1>
          <p className={styles.pageSub}>
            Asia/Manila · {formatShortDate(todayIso)} · Triage homeowner requests, route urgent
            safety escalations immediately (W03), review signed warranty terms, and track visits.
          </p>
        </div>

        <div className={styles.actions}>
          <a
            href="/api/client-care/forms/service-request"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Print Form 03 Intake
          </a>
          <a href="/api/client-care/export?kind=cases" className={styles.btnOutline}>
            CSV Register
          </a>
          {canEdit && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => setShowWalkIn((v) => !v)}
            >
              {showWalkIn ? 'Close Intake' : '+ Log Phone / Walk-in Case'}
            </button>
          )}
        </div>
      </div>

      {!dataset.schemaReady && (
        <div className={styles.statusWarn} role="status">
          <strong>Database migration required:</strong> Run{' '}
          <code>supabase/migrations/014_warranty_client_portal_schema.sql</code> in Supabase SQL
          Editor to enable After-Sales cases, component warranties, visit scheduling, and the
          Client Portal.
        </div>
      )}

      {urgentUnack.length > 0 && (
        <div className={styles.statusErr} role="alert">
          <strong>URGENT UNACKNOWLEDGED ({urgentUnack.length}):</strong> Client indicated
          possible immediate danger. Confirm live human handoff immediately regardless of warranty
          documents or photos (W03).
        </div>
      )}

      {ackState.error && <div className={styles.statusErr}>{ackState.error}</div>}
      {ackState.ok && <div className={styles.statusOk}>{ackState.message}</div>}
      {newState.error && <div className={styles.statusErr}>{newState.error}</div>}
      {newState.ok && <div className={styles.statusOk}>{newState.message}</div>}

      {/* KPI Strip */}
      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Active cases</span>
          <strong className={styles.kpiValue}>{activeCases.length}</strong>
          <span className={styles.kpiHint}>
            {urgentUnack.length} urgent unacknowledged · {visitsToday.length} visit(s) today
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>First-visit resolution</span>
          <strong className={styles.kpiValue}>
            {fvr.ratePct !== null ? `${fvr.ratePct}%` : '—'}
          </strong>
          <span className={styles.kpiHint}>
            {fvr.numerator} / {fvr.denominator} confirmed eligible cases
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Component warranty records</span>
          <strong className={styles.kpiValue}>{dataset.components.length}</strong>
          <span className={styles.kpiHint}>
            {dataset.handoverPacks.length} turnover pack(s) active
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Unconfirmed closures (W14)</span>
          <strong className={styles.kpiValue}>{unconfirmedClosed.length}</strong>
          <span className={styles.kpiHint}>Reported separately from confirmed closures</span>
        </article>
      </section>

      {/* Phone / Walk-in Staff Intake Form */}
      {showWalkIn && canEdit && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Log phone or walk-in service request (Form 03)</h2>
          </div>
          <form
            action={async (fd) => {
              await newAction(fd);
              setShowWalkIn(false);
            }}
            className={styles.formGrid}
          >
            <label className={styles.field}>
              <span className={styles.label}>Project code</span>
              <input
                name="project_code"
                className={styles.input}
                placeholder="e.g. PS-026"
                required
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Project name</span>
              <input name="project_name" className={styles.input} placeholder="Residence name" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Unit label</span>
              <input name="unit_label" className={styles.input} defaultValue="Main Unit" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Room / area</span>
              <input name="room_area" className={styles.input} placeholder="e.g. Ground-floor kitchen" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Channel</span>
              <select name="intake_channel" className={styles.select} defaultValue="phone">
                <option value="phone">Phone call</option>
                <option value="walk_in">Walk-in</option>
                <option value="email">Email</option>
                <option value="client_portal">Client portal</option>
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Immediate danger check (W03)</span>
              <select name="danger_flag" className={styles.select} defaultValue="no_danger">
                <option value="no_danger">No immediate danger reported</option>
                <option value="possible_danger">Possible immediate danger (URGENT)</option>
                <option value="unclear">Unclear</option>
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Requester name</span>
              <input name="reporter_name" className={styles.input} placeholder="Owner / occupant" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Existing punch ref (optional, W04)</span>
              <input name="linked_punch_ref" className={styles.input} placeholder="e.g. PL-012" />
            </label>
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Short concern title</span>
              <input
                name="title"
                className={styles.input}
                placeholder="e.g. Sink cabinet drawer sticks"
                required
              />
            </label>
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Description &amp; effect on normal use</span>
              <textarea name="description" rows={2} className={styles.textarea} required />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={newPending}>
                {newPending ? 'Logging…' : 'Create Service Case'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Triage Queue Filter Tabs & Table */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Cases ({visibleCases.length})</h2>
        </div>

        <div className={styles.filterBar} style={{ marginBottom: '12px' }}>
          {(
            [
              ['needs_action', 'Needs action'],
              ['urgent', 'Urgent'],
              ['coverage_review', 'Coverage review'],
              ['awaiting_confirm', 'Awaiting owner'],
              ['repeat', 'Repeat / Reopened'],
              ['all', 'All cases'],
            ] as Array<[QueueFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={queue === key ? styles.btnPrimary : styles.btnOutline}
              onClick={() => setQueue(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className={styles.filterBar} style={{ marginBottom: '14px' }}>
          <select
            className={styles.select}
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            style={{ maxWidth: '180px' }}
            aria-label="Filter by project"
          >
            <option value="">All projects</option>
            {projectCodes.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
          <input
            type="search"
            className={styles.input}
            placeholder="Search case ref, room, title, coordinator…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ maxWidth: '280px' }}
          />
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Case &amp; Received</th>
                <th>Property · Unit · Room</th>
                <th>Concern &amp; Issues</th>
                <th>Priority</th>
                <th>Status &amp; Next Update</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleCases.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: '#6b685d' }}>
                    No after-sales service cases yet. Cases submitted by clients in{' '}
                    <Link href="/client/service/new" style={{ fontWeight: 700, color: '#111210' }}>
                      Request Service
                    </Link>{' '}
                    or logged by phone/walk-in appear here.
                  </td>
                </tr>
              ) : (
                visibleCases.map((c) => {
                  const caseIssues = issuesByCase.get(c.id) ?? [];
                  const needsUrgentAck = c.is_urgent && !c.urgent_acknowledged_at;
                  return (
                    <tr key={c.id}>
                      <td>
                        <Link
                          href={`/after-sales/cases/${c.id}`}
                          style={{ fontWeight: 800, color: '#111210', textDecoration: 'none' }}
                        >
                          {c.case_ref}
                        </Link>
                        <div style={{ fontSize: '0.75rem', color: '#6b685d' }}>
                          {formatShortDate(c.received_at.slice(0, 10))} · {c.intake_channel}
                        </div>
                      </td>
                      <td>
                        <strong>
                          {c.project_code} · {c.unit_label}
                        </strong>
                        <div style={{ fontSize: '0.76rem', color: '#5b5a52' }}>
                          {c.room_area || c.project_name}
                        </div>
                      </td>
                      <td>
                        <strong>{c.title}</strong>
                        <div style={{ fontSize: '0.76rem', color: '#5b5a52' }}>
                          {caseIssues.length} issue line(s)
                          {c.linked_punch_ref ? ` · Punch ${c.linked_punch_ref}` : ''}
                        </div>
                      </td>
                      <td>
                        <strong style={{ color: c.is_urgent ? '#b42318' : '#111210' }}>
                          {PRIORITY_LABELS[c.priority]}
                        </strong>
                      </td>
                      <td>
                        <strong>{CASE_STATUS_LABELS[c.status]}</strong>
                        <div style={{ fontSize: '0.75rem', color: '#6b685d' }}>
                          {c.coordinator_name || 'Unassigned'} · Due{' '}
                          {c.next_client_update_due ? formatShortDate(c.next_client_update_due) : 'TBD'}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {needsUrgentAck && canEdit && (
                            <form action={ackAction}>
                              <input type="hidden" name="case_id" value={c.id} />
                              <button
                                type="submit"
                                className={`${styles.btnPrimary} ${styles.btnSmall}`}
                                disabled={ackPending}
                              >
                                Confirm Handoff
                              </button>
                            </form>
                          )}
                          <Link
                            href={`/after-sales/cases/${c.id}`}
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                          >
                            Open ›
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
