'use client';

import { useActionState, useMemo, useState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import { computeProjectProgress } from '@/domain/pm';
import type { PmProjectDetailDataset } from '@/lib/pm/dal';
import {
  submitDailyReportAction,
  verifyReportLineAction,
  type PmActionResult,
} from '../../actions';
import styles from '@/app/estimates/estimates.module.css';
import pmStyles from '../../pm.module.css';

const initialResult: PmActionResult = { ok: false, message: '' };

export function PmDiaryClient({
  role,
  detail,
}: {
  role: UserRole;
  detail: PmProjectDetailDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const taskMap = useMemo(() => new Map(detail.tasks.map((t) => [t.id, t])), [detail.tasks]);

  // Foreman form state (kept together across Cards 1 & 2, idempotent submission_key for P08!)
  const [reportDate, setReportDate] = useState(detail.todayIso);
  const [shift, setShift] = useState<'Day' | 'Night' | 'Extended'>('Day');
  const [weather, setWeather] = useState('Clear');
  const [crewCount, setCrewCount] = useState('8');
  const [equipmentNotes, setEquipmentNotes] = useState('');
  const [tomorrowPlan, setTomorrowPlan] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState(detail.tasks[0]?.id ?? '');
  const [reportedQtyText, setReportedQtyText] = useState('');
  const [zoneLabel, setZoneLabel] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [submissionKey, setSubmissionKey] = useState(() => crypto.randomUUID());

  // Site Engineer review state
  const pendingLines = detail.reportLines.filter((l) => l.status === 'pending_review');
  const [selectedReviewLineId, setSelectedReviewLineId] = useState(pendingLines[0]?.id ?? '');
  const activeReviewLine =
    pendingLines.find((l) => l.id === selectedReviewLineId) ?? pendingLines[0] ?? null;
  const [acceptQtyText, setAcceptQtyText] = useState(
    activeReviewLine ? String(activeReviewLine.reported_qty) : '',
  );
  const [reviewComment, setReviewComment] = useState('');

  const [submitState, submitAction, submitPending] = useActionState(
    submitDailyReportAction,
    initialResult,
  );
  const [verifyState, verifyAction, verifyPending] = useActionState(
    verifyReportLineAction,
    initialResult,
  );

  const selectedTask = taskMap.get(selectedTaskId);
  const reportedNum = Number.parseFloat(reportedQtyText || '0') || 0;
  const currentProgress = useMemo(() => computeProjectProgress(detail.tasks), [detail.tasks]);

  // Live preview of project progress AFTER engineer approves acceptQtyText (Mockup 03 Card 3!)
  const reviewPreview = (() => {
    if (!activeReviewLine) return null;
    const task = taskMap.get(activeReviewLine.task_id);
    if (!task) return null;
    const acceptNum = Math.max(0, Number.parseFloat(acceptQtyText || '0') || 0);
    const nextTaskVerified = Math.min(task.approved_qty, task.verified_qty + acceptNum);
    const nextTaskPct =
      task.approved_qty > 0 ? Math.round((nextTaskVerified / task.approved_qty) * 100) : 0;
    const simulatedTasks = detail.tasks.map((t) =>
      t.id === task.id ? { ...t, verified_qty: nextTaskVerified } : t,
    );
    const nextOverall = computeProjectProgress(simulatedTasks).verifiedPct;
    return {
      task,
      acceptNum,
      nextTaskVerified,
      nextTaskPct,
      beforeOverall: currentProgress.verifiedPct,
      afterOverall: nextOverall,
    };
  })();

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Daily site report</h1>
          <p className={styles.pageSub}>
            {detail.cf.name} ({detail.cf.code}) / {formatShortDate(detail.todayIso)}{' '}
            {detail.todayIso.slice(0, 4)} · Only verified quantities update official progress.
          </p>
        </div>
      </div>

      {submitState.message && (
        <div className={submitState.ok ? styles.statusOk : styles.statusErr} role="status">
          {submitState.message}
        </div>
      )}
      {verifyState.message && (
        <div className={verifyState.ok ? styles.statusOk : styles.statusErr} role="status">
          {verifyState.message}
        </div>
      )}

      {/* 3-Card Mobile-First Site Diary & Engineer Verification Flow (Mockup 03) */}
      <div className={pmStyles.diaryGrid}>
        <form
          action={async (fd) => {
            await submitAction(fd);
            setSubmissionKey(crypto.randomUUID());
            setReportedQtyText('');
          }}
          className={pmStyles.foremanPair}
        >
          <input type="hidden" name="pm_project_id" value={detail.pm.id} />
          <input type="hidden" name="submission_key" value={submissionKey} />

        {/* CARD 1: Foreman 1 of 2 — Today on site */}
        <section className={pmStyles.phoneCard} aria-labelledby="diary-card-1">
          <div className={styles.panelHead}>
            <span className={styles.kpiHint}>Foreman / 1 of 2</span>
            <strong style={{ color: '#1d3b66', fontSize: '0.8rem' }}>{detail.cf.code}</strong>
          </div>
          <h2 id="diary-card-1" style={{ margin: 0, fontSize: '1.2rem' }}>
            Today on site
          </h2>

          <label className={styles.field}>
            Date
            <input
              name="report_date"
              type="date"
              required
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
            />
          </label>
          <label className={styles.field}>
            Shift
            <select
              name="shift"
              value={shift}
              onChange={(e) => setShift(e.target.value as 'Day' | 'Night' | 'Extended')}
            >
              <option value="Day">Day shift</option>
              <option value="Night">Night shift</option>
              <option value="Extended">Extended / OT</option>
            </select>
          </label>
          <label className={styles.field}>
            Site Conditions
            <select
              name="weather_conditions"
              value={weather}
              onChange={(e) => setWeather(e.target.value)}
            >
              <option value="Clear">Clear</option>
              <option value="Partly cloudy">Partly cloudy</option>
              <option value="Light rain">Light rain</option>
              <option value="Heavy rain / work halted">Heavy rain / work halted</option>
            </select>
          </label>
          <label className={styles.field}>
            Crew on site (workers)
            <input
              name="crew_count"
              type="number"
              min={0}
              value={crewCount}
              onChange={(e) => setCrewCount(e.target.value)}
            />
          </label>
          <label className={styles.field}>
            Equipment / Deliveries (Optional)
            <input
              name="equipment_notes"
              value={equipmentNotes}
              onChange={(e) => setEquipmentNotes(e.target.value)}
              placeholder="e.g. 1 concrete mixer, 60 bags cement"
            />
          </label>
          <label className={styles.field}>
            Tomorrow&apos;s plan (Optional)
            <input
              name="tomorrow_plan"
              value={tomorrowPlan}
              onChange={(e) => setTomorrowPlan(e.target.value)}
              placeholder="e.g. Continue CHB wall layout & plastering"
            />
          </label>
        </section>

        {/* CARD 2: Foreman 2 of 2 — Record work */}
        <section className={pmStyles.phoneCard} aria-labelledby="diary-card-2">
          <div className={styles.panelHead}>
            <span className={styles.kpiHint}>Foreman / 2 of 2</span>
            <strong style={{ color: '#1d3b66', fontSize: '0.8rem' }}>{detail.cf.code}</strong>
          </div>
          <h2 id="diary-card-2" style={{ margin: 0, fontSize: '1.2rem' }}>
            Record work
          </h2>

          <label className={styles.field}>
            Task
            <select
              name="task_id"
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
            >
              {detail.tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.task_code} · {t.title} ({t.unit})
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            Completed today ({selectedTask?.unit ?? 'qty'})
            <input
              name="reported_qty"
              inputMode="decimal"
              value={reportedQtyText}
              onChange={(e) => setReportedQtyText(e.target.value)}
              placeholder="e.g. 10.00"
            />
          </label>

          {selectedTask && (
            <div style={{ display: 'grid', gap: '6px', padding: '10px 0', borderTop: '1px solid #eceae2', borderBottom: '1px solid #eceae2', fontSize: '0.84rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className={styles.kpiHint}>Previous verified</span>
                <strong>
                  {selectedTask.verified_qty} {selectedTask.unit}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className={styles.kpiHint}>If approved</span>
                <strong>
                  {Number((selectedTask.verified_qty + reportedNum).toFixed(2))} of{' '}
                  {selectedTask.approved_qty} {selectedTask.unit}
                </strong>
              </div>
            </div>
          )}

          <label className={styles.field}>
            Floor / Zone (Optional)
            <input
              name="zone_label"
              value={zoneLabel}
              onChange={(e) => setZoneLabel(e.target.value)}
              placeholder="e.g. Ground floor east wall"
            />
          </label>

          <label className={styles.field}>
            Photo / Measurement Evidence Note
            <input
              name="evidence_note"
              value={evidenceNote}
              onChange={(e) => setEvidenceNote(e.target.value)}
              placeholder="e.g. 2 photos attached, verified tape measurement"
            />
          </label>

          {canEdit && (
            <button
              type="submit"
              className={styles.btnPrimary}
              style={{ width: '100%' }}
              disabled={submitPending}
            >
              {submitPending ? 'Submitting…' : 'Submit for review'}
            </button>
          )}
          <span className={styles.kpiHint}>
            Retrying an interrupted submit reuses the same key so work is never added twice.
          </span>
        </section>
        </form>

        {/* CARD 3: Site engineer / Review — Verify quantity (dedicated form for React 19 action compliance) */}
        <section className={pmStyles.phoneCard} aria-labelledby="diary-card-3">
          <div className={styles.panelHead}>
            <span className={styles.kpiHint}>Site engineer / Review</span>
            <strong style={{ color: '#1d3b66', fontSize: '0.8rem' }}>{detail.cf.code}</strong>
          </div>
          <h2 id="diary-card-3" style={{ margin: 0, fontSize: '1.2rem' }}>
            Verify quantity
          </h2>

          {pendingLines.length === 0 || !activeReviewLine || !reviewPreview ? (
            <p className={styles.kpiHint}>
              No pending quantities awaiting verification right now. Submit a daily report on the
              left to test engineer verification.
            </p>
          ) : (
            <>
              <div className={styles.panelHead}>
                <span className={`${styles.badge} ${styles.badgeAmber}`}>
                  Awaiting review ({pendingLines.length})
                </span>
                {pendingLines.length > 1 && (
                  <select
                    aria-label="Choose pending report line"
                    className={styles.select}
                    style={{ minHeight: '32px', fontSize: '0.78rem' }}
                    value={activeReviewLine.id}
                    onChange={(e) => {
                      setSelectedReviewLineId(e.target.value);
                      const next = pendingLines.find((l) => l.id === e.target.value);
                      if (next) setAcceptQtyText(String(next.reported_qty));
                    }}
                  >
                    {pendingLines.map((l) => {
                      const t = taskMap.get(l.task_id);
                      return (
                        <option key={l.id} value={l.id}>
                          {t?.task_code ?? 'Task'} · {l.reported_qty} {t?.unit ?? ''}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>

              <div style={{ display: 'grid', gap: '6px', fontSize: '0.84rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{reviewPreview.task.title}</span>
                  <strong>
                    {activeReviewLine.reported_qty} {reviewPreview.task.unit} reported
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className={styles.kpiHint}>Previous verified</span>
                  <strong>
                    {reviewPreview.task.verified_qty} {reviewPreview.task.unit}
                  </strong>
                </div>
              </div>

              <label className={styles.field}>
                Accept today ({reviewPreview.task.unit}) — partial acceptance supported
                <input
                  inputMode="decimal"
                  value={acceptQtyText}
                  onChange={(e) => setAcceptQtyText(e.target.value)}
                />
              </label>

              <label className={styles.field}>
                Review Comment (Optional)
                <input
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="e.g. Partial accept; balance pending plaster check"
                />
              </label>

              <div className={styles.statusOk}>
                <div style={{ fontSize: '0.76rem', fontWeight: 700 }}>After approval</div>
                <div>
                  <strong>
                    {reviewPreview.nextTaskVerified} {reviewPreview.task.unit} verified ·{' '}
                    {reviewPreview.nextTaskPct}%
                  </strong>
                </div>
                <div style={{ fontSize: '0.82rem' }}>
                  Project progress:{' '}
                  <strong>
                    {reviewPreview.beforeOverall}% → {reviewPreview.afterOverall}%
                  </strong>
                </div>
              </div>

              {canEdit && (
                <form action={verifyAction} style={{ display: 'grid', gap: '8px' }}>
                  <input type="hidden" name="pm_project_id" value={detail.pm.id} />
                  <input type="hidden" name="line_id" value={activeReviewLine.id} />
                  <input type="hidden" name="accept_qty" value={acceptQtyText || '0'} />
                  <input
                    type="hidden"
                    name="review_comment"
                    value={reviewComment}
                  />
                  <button
                    type="submit"
                    name="decision"
                    value="approve"
                    className={styles.btnPrimary}
                    style={{ width: '100%' }}
                    disabled={verifyPending}
                  >
                    {verifyPending
                      ? 'Approving…'
                      : `Approve ${acceptQtyText || '0'} ${reviewPreview.task.unit}`}
                  </button>
                  <button
                    type="submit"
                    name="decision"
                    value="return"
                    className={styles.btnOutline}
                    style={{ width: '100%' }}
                    disabled={verifyPending}
                  >
                    Return with comments
                  </button>
                </form>
              )}
            </>
          )}
        </section>
      </div>

      {/* Recent Diary & Verification History */}
      <section className={styles.panel}>
        <h2>Recent Site Diary &amp; Quantity Verifications</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Shift &amp; Weather</th>
                <th className={styles.num}>Crew</th>
                <th>Equipment &amp; Tomorrow&apos;s Plan</th>
                <th>Reporter</th>
              </tr>
            </thead>
            <tbody>
              {detail.reports.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '20px' }}>
                    No daily site reports submitted yet.
                  </td>
                </tr>
              ) : (
                detail.reports.map((r) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{r.report_date}</td>
                    <td>
                      {r.shift} · {r.weather_conditions}
                    </td>
                    <td className={styles.num}>{r.crew_count}</td>
                    <td>
                      {r.equipment_notes || '—'}
                      {r.tomorrow_plan && <div className={styles.kpiHint}>Next: {r.tomorrow_plan}</div>}
                    </td>
                    <td>{detail.actorNames[r.reported_by] ?? 'Site team'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
