'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  REVIEW_STATUS_LABELS,
  formatMinutesAsHours,
} from '@/domain/payroll';
import type { PayrollDataset } from '@/lib/payroll/dal';
import { recordDailyAttendanceAction, type PayActionState } from '@/app/payroll/actions';
import styles from '@/app/estimates/estimates.module.css';
import inv from '@/app/inventory/inventory.module.css';

const INIT_STATE: PayActionState = { ok: false };
const OFFLINE_KEY = 'ps_attendance_offline_queue_v1';

type OfflinePunch = {
  id: string;
  idempotencyKey: string;
  workerId: string;
  workerLabel: string;
  projectCode: string;
  projectName: string;
  workCode: string;
  workDate: string;
  timeIn: string;
  breakOut: string;
  breakBack: string;
  timeOut: string;
  standbyMinutes: string;
  reason: string;
};

function readOfflineQueue(): OfflinePunch[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_KEY);
    return raw ? (JSON.parse(raw) as OfflinePunch[]) : [];
  } catch {
    return [];
  }
}

export function TodayClient({
  role,
  dataset,
  todayIso,
  initialProjectId = '',
}: {
  role: UserRole;
  dataset: PayrollDataset;
  todayIso: string;
  initialProjectId?: string;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [workDate, setWorkDate] = useState(todayIso);
  const [selectedProjId, setSelectedProjId] = useState(
    initialProjectId || dataset.projects[0]?.id || '',
  );
  const [search, setSearch] = useState('');
  const [workerId, setWorkerId] = useState(dataset.workers.find((w) => w.is_active)?.id ?? '');
  const [workCode, setWorkCode] = useState('');
  const [timeIn, setTimeIn] = useState('');
  const [breakOut, setBreakOut] = useState('');
  const [breakBack, setBreakBack] = useState('');
  const [timeOut, setTimeOut] = useState('');
  const [standbyMinutes, setStandbyMinutes] = useState('0');
  const [leaveCategory, setLeaveCategory] = useState('');
  const [crossesMidnight, setCrossesMidnight] = useState(false);
  const [otPreAuth, setOtPreAuth] = useState(false);
  const [otAuthRef, setOtAuthRef] = useState('');
  const [reason, setReason] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  );
  const [offlineQueue, setOfflineQueue] = useState<OfflinePunch[]>(readOfflineQueue);

  const [state, action, pending] = useActionState(recordDailyAttendanceAction, INIT_STATE);

  const selectedProj = dataset.projects.find((p) => p.id === selectedProjId) ?? null;
  const workerMap = new Map(dataset.workers.map((w) => [w.id, w]));

  const activeWorkers = dataset.workers.filter((w) => {
    if (!w.is_active) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return `${w.employee_code} ${w.full_name} ${w.trade}`.toLowerCase().includes(q);
  });

  const dateSegments = dataset.segments.filter(
    (s) =>
      s.work_date === workDate &&
      (!selectedProj || s.cf_project_id === selectedProj.id || s.project_code === selectedProj.code),
  );

  const distinctPresent = new Set(dateSegments.map((s) => s.worker_id)).size;
  const missingOutCount = dateSegments.filter((s) => s.is_missing_checkout).length;

  const saveOnDevice = () => {
    const w = workerMap.get(workerId);
    if (!w || !timeIn) return;
    const item: OfflinePunch = {
      id: `off-${Date.now()}`,
      idempotencyKey,
      workerId,
      workerLabel: `${w.employee_code} · ${w.full_name}`,
      projectCode: selectedProj?.code ?? 'SITE',
      projectName: selectedProj?.name ?? 'Site',
      workCode: workCode || 'GEN-01',
      workDate,
      timeIn,
      breakOut,
      breakBack,
      timeOut,
      standbyMinutes,
      reason,
    };
    const next = [item, ...offlineQueue];
    setOfflineQueue(next);
    try {
      window.localStorage.setItem(OFFLINE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota
    }
    setIdempotencyKey(`att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  };

  const removeOffline = (id: string) => {
    const next = offlineQueue.filter((q) => q.id !== id);
    setOfflineQueue(next);
    try {
      window.localStorage.setItem(OFFLINE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Daily crew attendance</h1>
          <p className={styles.pageSub}>
            {selectedProj ? `${selectedProj.code} · ${selectedProj.name}` : 'All active sites'} ·{' '}
            {formatShortDate(workDate)} · Times start blank; record actual hours only (no pay rates
            shown in site view).
          </p>
        </div>

        <div className={styles.actions}>
          <a
            href={`/api/payroll/forms/daily-attendance?date=${workDate}&project=${encodeURIComponent(selectedProj?.code ?? '')}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Print Site Sheet 01
          </a>
          <Link href="/attendance/review" className={styles.btnOutline}>
            Review exceptions ›
          </Link>
        </div>
      </div>

      {/* Site & Date Selector */}
      <div className={styles.filterBar} style={{ marginBottom: '16px' }}>
        <select
          aria-label="Select project site"
          className={styles.select}
          value={selectedProjId}
          onChange={(e) => setSelectedProjId(e.target.value)}
        >
          <option value="">All projects ({dataset.projects.length})</option>
          {dataset.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} · {p.name}
            </option>
          ))}
        </select>

        <input
          type="date"
          aria-label="Work date"
          className={styles.input}
          value={workDate}
          onChange={(e) => setWorkDate(e.target.value)}
        />

        <input
          type="search"
          className={styles.input}
          placeholder="Search worker ID, name, or trade…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ flex: 1, minWidth: '220px' }}
        />
      </div>

      {/* Distinct Headcount KPI Strip */}
      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>On site (distinct people)</span>
          <strong className={styles.kpiValue}>{distinctPresent}</strong>
          <span className={styles.kpiHint}>{dateSegments.length} site visit log(s)</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Missing checkouts</span>
          <strong className={`${styles.kpiValue} ${missingOutCount > 0 ? styles.warn : ''}`}>
            {missingOutCount}
          </strong>
          <span className={styles.kpiHint}>Marked Needs confirmation (never fabricated)</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Saved on device (unsynced)</span>
          <strong className={styles.kpiValue}>{offlineQueue.length}</strong>
          <span className={styles.kpiHint}>Reuses event ID on sync retry (P02)</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Active crew roster</span>
          <strong className={styles.kpiValue}>{activeWorkers.length}</strong>
          <span className={styles.kpiHint}>
            <Link href="/payroll/settings" style={{ color: 'inherit' }}>
              Manage roster in Settings ›
            </Link>
          </span>
        </article>
      </section>

      {state.error && <div className={styles.statusErr}>{state.error}</div>}
      {state.ok && <div className={styles.statusOk}>{state.message}</div>}

      {/* Offline Saved-on-Device Queue */}
      {offlineQueue.length > 0 && (
        <section className={styles.panel} style={{ marginBottom: '18px' }}>
          <div className={styles.panelHead}>
            <h2>
              Saved on device <span className={inv.syncBadge}>Not yet synced ({offlineQueue.length})</span>
            </h2>
          </div>
          <div style={{ display: 'grid', gap: '8px' }}>
            {offlineQueue.map((item) => (
              <form
                key={item.id}
                action={async (fd) => {
                  await action(fd);
                  removeOffline(item.id);
                }}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px 12px',
                  border: '1px solid #d6d4cb',
                  borderRadius: '8px',
                  flexWrap: 'wrap',
                }}
              >
                <input type="hidden" name="idempotency_key" value={item.idempotencyKey} />
                <input type="hidden" name="worker_id" value={item.workerId} />
                <input type="hidden" name="project_code" value={item.projectCode} />
                <input type="hidden" name="project_name" value={item.projectName} />
                <input type="hidden" name="work_code" value={item.workCode} />
                <input type="hidden" name="work_date" value={item.workDate} />
                <input type="hidden" name="time_in" value={item.timeIn} />
                <input type="hidden" name="break_out" value={item.breakOut} />
                <input type="hidden" name="break_back" value={item.breakBack} />
                <input type="hidden" name="time_out" value={item.timeOut} />
                <input type="hidden" name="standby_minutes" value={item.standbyMinutes} />
                <input type="hidden" name="reason" value={item.reason} />
                <div style={{ fontSize: '0.86rem' }}>
                  <strong>{item.workerLabel}</strong> · {item.projectCode} · {item.workDate} · In{' '}
                  {item.timeIn} {item.timeOut ? `→ Out ${item.timeOut}` : '(No checkout yet)'}
                </div>
                <div className={styles.actions}>
                  <button type="submit" className={`${styles.btnPrimary} ${styles.btnSmall}`} disabled={!canEdit}>
                    Sync now
                  </button>
                  <button
                    type="button"
                    className={`${styles.btnOutline} ${styles.btnSmall}`}
                    onClick={() => removeOffline(item.id)}
                  >
                    Discard
                  </button>
                </div>
              </form>
            ))}
          </div>
        </section>
      )}

      {/* Field Crew Punch Entry Form */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Record crew attendance event (24-hour local time)</h2>
          <span className={inv.syncBadge}>Asia/Manila</span>
        </div>

        {activeWorkers.length === 0 ? (
          <p className={styles.pageSub}>
            No active workers registered yet. Add workers and site assignments in{' '}
            <Link href="/payroll/settings" style={{ fontWeight: 700, color: '#1c4e80' }}>
              Payroll Settings ›
            </Link>
          </p>
        ) : (
          <form
            action={async (fd) => {
              await action(fd);
              setIdempotencyKey(`att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
            }}
            className={styles.formGrid}
          >
            <input type="hidden" name="idempotency_key" value={idempotencyKey} />
            <input type="hidden" name="cf_project_id" value={selectedProj?.id ?? ''} />
            <input type="hidden" name="project_code" value={selectedProj?.code ?? 'SITE'} />
            <input type="hidden" name="project_name" value={selectedProj?.name ?? 'Site'} />
            <input type="hidden" name="work_date" value={workDate} />
            <input type="hidden" name="crosses_midnight" value={crossesMidnight ? 'true' : 'false'} />
            <input type="hidden" name="ot_pre_authorized" value={otPreAuth ? 'true' : 'false'} />

            <label className={styles.field}>
              <span className={styles.label}>Worker (active roster)</span>
              <select
                name="worker_id"
                className={styles.select}
                value={workerId}
                onChange={(e) => setWorkerId(e.target.value)}
                required
              >
                {activeWorkers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.employee_code} · {w.full_name} {w.trade ? `(${w.trade})` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Work package / task code</span>
              <input
                name="work_code"
                className={styles.input}
                value={workCode}
                onChange={(e) => setWorkCode(e.target.value)}
                placeholder="e.g. FIN-01"
              />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Day classification</span>
              <select name="day_type" className={styles.select} defaultValue="ordinary">
                <option value="ordinary">Ordinary working day</option>
                <option value="rest_day">Scheduled rest day</option>
                <option value="special_non_working">Special non-working day</option>
                <option value="regular_holiday">Regular holiday</option>
              </select>
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Time in (24h HH:MM)</span>
              <input
                name="time_in"
                className={styles.input}
                value={timeIn}
                onChange={(e) => setTimeIn(e.target.value)}
                placeholder="08:00"
                required
              />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Unpaid break out (HH:MM)</span>
              <input
                name="break_out"
                className={styles.input}
                value={breakOut}
                onChange={(e) => setBreakOut(e.target.value)}
                placeholder="12:00"
              />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Break back (HH:MM)</span>
              <input
                name="break_back"
                className={styles.input}
                value={breakBack}
                onChange={(e) => setBreakBack(e.target.value)}
                placeholder="13:00"
              />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Time out (leave blank if still on site)</span>
              <input
                name="time_out"
                className={styles.input}
                value={timeOut}
                onChange={(e) => setTimeOut(e.target.value)}
                placeholder="17:00 or blank"
              />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Rain / shutdown standby (mins)</span>
              <input
                type="number"
                name="standby_minutes"
                min="0"
                className={styles.input}
                value={standbyMinutes}
                onChange={(e) => setStandbyMinutes(e.target.value)}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Leave / absence (if applicable)</span>
              <select
                name="leave_category"
                className={styles.select}
                value={leaveCategory}
                onChange={(e) => setLeaveCategory(e.target.value)}
              >
                <option value="">Present on site</option>
                <option value="paid_leave">Paid leave</option>
                <option value="unpaid_leave">Unpaid leave</option>
                <option value="absent">Absent</option>
              </select>
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Overtime authorization reference (optional)</span>
              <input
                name="ot_auth_ref"
                className={styles.input}
                value={otAuthRef}
                onChange={(e) => setOtAuthRef(e.target.value)}
                placeholder="OT request ref if pre-approved"
              />
            </label>

            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Notes / site transfer / standby explanation</span>
              <input
                name="reason"
                className={styles.input}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Work performed, transfer notes, or rain stop/restart times"
              />
            </label>

            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '18px', flexWrap: 'wrap', fontSize: '0.86rem' }}>
              <label style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={otPreAuth}
                  onChange={(e) => setOtPreAuth(e.target.checked)}
                />
                Extra time was pre-authorized
              </label>
              <label style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={crossesMidnight}
                  onChange={(e) => setCrossesMidnight(e.target.checked)}
                />
                Overnight shift crosses midnight (keeps single shift ID — P09)
              </label>
            </div>

            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button type="submit" className={styles.btnPrimary} disabled={!canEdit || pending}>
                {pending ? 'Syncing…' : 'Sync Attendance Entry'}
              </button>
              <button
                type="button"
                className={styles.btnOutline}
                onClick={saveOnDevice}
                disabled={!workerId || !timeIn}
              >
                Save on Device (Offline Queue)
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Recorded Crew Sheet for Selected Date */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Recorded attendance for {formatShortDate(workDate)} ({dateSegments.length})</h2>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Ref</th>
                <th>Worker</th>
                <th>Site · Task</th>
                <th>In / Break / Out</th>
                <th className={styles.num}>Worked</th>
                <th className={styles.num}>OT</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {dateSegments.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '22px', color: '#6b685d' }}>
                    No attendance recorded for {formatShortDate(workDate)} yet.
                  </td>
                </tr>
              ) : (
                dateSegments.map((s) => {
                  const w = workerMap.get(s.worker_id);
                  return (
                    <tr key={s.id}>
                      <td><strong>{s.segment_ref}</strong></td>
                      <td>
                        <strong>{w?.employee_code ?? ''}</strong> {w?.full_name ?? ''}
                      </td>
                      <td>{s.project_code} · {s.work_code}</td>
                      <td>
                        {s.time_in_text}
                        {s.break_out_text ? ` (${s.break_out_text}–${s.break_back_text})` : ''} →{' '}
                        {s.is_missing_checkout ? (
                          <strong style={{ color: '#b42318' }}>Needs confirmation</strong>
                        ) : (
                          s.time_out_text
                        )}
                      </td>
                      <td className={styles.num}>
                        {s.is_missing_checkout ? '—' : formatMinutesAsHours(s.worked_minutes)}
                      </td>
                      <td className={styles.num}>
                        {s.overtime_minutes > 0 ? formatMinutesAsHours(s.overtime_minutes) : '0'}
                      </td>
                      <td>{REVIEW_STATUS_LABELS[s.review_status]}</td>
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
