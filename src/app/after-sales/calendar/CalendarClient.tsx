'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  bookAppointmentSlotAction,
  type ClientCareActionState,
} from '@/lib/client-care/actions';
import type { ClientCareDataset } from '@/lib/client-care/dal';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: ClientCareActionState = { ok: false };

const MANILA_WINDOWS = [
  '08:00-10:00',
  '09:00-11:00',
  '11:00-13:00',
  '13:00-15:00',
  '15:00-17:00',
];

export function CalendarClient({
  role,
  dataset,
  todayIso,
}: {
  role: UserRole;
  dataset: ClientCareDataset;
  todayIso: string;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [selectedCaseId, setSelectedCaseId] = useState(dataset.cases[0]?.id ?? '');
  const [bookState, bookAction, bookPending] = useActionState(
    bookAppointmentSlotAction,
    INIT_STATE,
  );

  const caseById = new Map(dataset.cases.map((c) => [c.id, c]));
  const selectedCase = caseById.get(selectedCaseId) ?? null;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Visits, dispatch &amp; Manila calendar</h1>
          <p className={styles.pageSub}>
            Reserve technician windows atomically (W07 prevents double-booking the same team and
            window). Separate inspection visits from authorized repair work orders (W08).
          </p>
        </div>

        <div className={styles.actions}>
          <a
            href="/api/client-care/forms/visit-record"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Blank Form 04 Service Visit
          </a>
        </div>
      </div>

      {bookState.error && <div className={styles.statusErr}>{bookState.error}</div>}
      {bookState.ok && <div className={styles.statusOk}>{bookState.message}</div>}

      {canEdit && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Book appointment &amp; issue work order</h2>
          </div>

          {dataset.cases.length === 0 ? (
            <p className={styles.pageSub}>
              No service cases exist yet. Log a case first before booking a visit.
            </p>
          ) : (
            <form action={bookAction} className={styles.formGrid}>
              <label className={styles.field}>
                <span className={styles.label}>Service case</span>
                <select
                  name="case_id"
                  className={styles.select}
                  value={selectedCaseId}
                  onChange={(e) => setSelectedCaseId(e.target.value)}
                  required
                >
                  {dataset.cases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.case_ref} · {c.project_code} ({c.unit_label}) — {c.title}
                    </option>
                  ))}
                </select>
              </label>

              <input type="hidden" name="project_code" value={selectedCase?.project_code ?? ''} />
              <input type="hidden" name="project_name" value={selectedCase?.project_name ?? ''} />
              <input type="hidden" name="unit_label" value={selectedCase?.unit_label ?? 'Main Unit'} />

              <label className={styles.field}>
                <span className={styles.label}>Visit type (W08)</span>
                <select name="visit_type" className={styles.select} defaultValue="inspection">
                  <option value="inspection">Inspection only (no repair auth implied)</option>
                  <option value="repair">Authorized repair</option>
                  <option value="mixed">Mixed (covered + approved optional)</option>
                </select>
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Technician or trade team</span>
                <input
                  name="assigned_tech_name"
                  className={styles.input}
                  placeholder="e.g. Joinery Team A"
                  required
                />
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Trade</span>
                <input name="trade" className={styles.input} placeholder="e.g. Joinery / Plumbing" />
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Visit date (Manila)</span>
                <input
                  type="date"
                  name="slot_date"
                  className={styles.input}
                  defaultValue={todayIso}
                  required
                />
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Time window (Asia/Manila)</span>
                <select name="slot_window" className={styles.select} defaultValue="09:00-11:00">
                  {MANILA_WINDOWS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Initial status</span>
                <select name="appointment_status" className={styles.select} defaultValue="proposed">
                  <option value="proposed">Proposed (awaiting owner confirm)</option>
                  <option value="confirmed">Confirmed by owner</option>
                </select>
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Approval ref (if repair)</span>
                <input name="approval_ref" className={styles.input} placeholder="Coverage or QTN ref" />
              </label>

              <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
                <span className={styles.label}>Authorized scope for technician</span>
                <input
                  name="authorized_scope"
                  className={styles.input}
                  placeholder="Exact scope permitted on this visit"
                />
              </label>

              <div style={{ gridColumn: '1 / -1' }}>
                <button type="submit" className={styles.btnPrimary} disabled={bookPending}>
                  {bookPending ? 'Reserving slot…' : 'Reserve Slot & Issue Work Order'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Scheduled Work Orders */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Scheduled visits &amp; work orders ({dataset.workOrders.length})</h2>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Work Order &amp; Case</th>
                <th>Property &amp; Unit</th>
                <th>Manila Slot</th>
                <th>Tech / Trade &amp; Type</th>
                <th>Status</th>
                <th>Views</th>
              </tr>
            </thead>
            <tbody>
              {dataset.workOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '22px', color: '#6b685d' }}>
                    No visits scheduled yet.
                  </td>
                </tr>
              ) : (
                dataset.workOrders.map((wo) => {
                  const parent = caseById.get(wo.case_id);
                  return (
                    <tr key={wo.id}>
                      <td>
                        <strong>{wo.wo_ref}</strong>
                        <div style={{ fontSize: '0.75rem', color: '#6b685d' }}>
                          {parent ? (
                            <Link
                              href={`/after-sales/cases/${parent.id}`}
                              style={{ color: '#1c4e80', textDecoration: 'none', fontWeight: 700 }}
                            >
                              {parent.case_ref}
                            </Link>
                          ) : (
                            'Case'
                          )}
                        </div>
                      </td>
                      <td>
                        {wo.project_code} · {wo.unit_label}
                      </td>
                      <td>
                        <strong>{formatShortDate(wo.slot_date)}</strong>
                        <div style={{ fontSize: '0.75rem', color: '#5b5a52' }}>
                          {wo.slot_window} Manila
                        </div>
                      </td>
                      <td>
                        <strong>{wo.assigned_tech_name}</strong>
                        <div style={{ fontSize: '0.75rem', color: '#5b5a52', textTransform: 'capitalize' }}>
                          {wo.visit_type} {wo.trade ? `· ${wo.trade}` : ''}
                        </div>
                      </td>
                      <td style={{ textTransform: 'capitalize' }}>
                        <strong>{wo.appointment_status.replace('_', ' ')}</strong>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <Link
                            href={`/service/work-orders/${wo.id}`}
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                          >
                            Tech View ›
                          </Link>
                          <a
                            href={`/api/client-care/forms/visit-record?id=${wo.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                          >
                            Form 04
                          </a>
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
