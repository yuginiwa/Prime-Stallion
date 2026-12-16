'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { diffDaysIso, formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  PM_TASK_STATUS_LABELS,
  computeForecastDelayDays,
  computeProjectProgress,
  findOutdatedDrawingTasks,
  validateScheduleBaseline,
} from '@/domain/pm';
import type { PmProjectDetailDataset } from '@/lib/pm/dal';
import {
  addPmTaskAction,
  approveBaselineAction,
  updateProjectForecastAction,
  type PmActionResult,
} from '../../actions';
import styles from '@/app/estimates/estimates.module.css';
import pmStyles from '../../pm.module.css';

const initialResult: PmActionResult = { ok: false, message: '' };

export function PmScheduleClient({
  role,
  detail,
}: {
  role: UserRole;
  detail: PmProjectDetailDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [showAddTask, setShowAddTask] = useState(false);

  const [addState, addAction, addPending] = useActionState(addPmTaskAction, initialResult);
  const [baseState, baseAction, basePending] = useActionState(approveBaselineAction, initialResult);
  const [fcState, fcAction, fcPending] = useActionState(updateProjectForecastAction, initialResult);

  const prog = computeProjectProgress(detail.tasks);
  const baselineCheck = validateScheduleBaseline(detail.tasks);
  const delayDays = computeForecastDelayDays(
    detail.pm.agreed_finish_date,
    detail.pm.forecast_finish_date,
  );
  const outdatedDrawings = findOutdatedDrawingTasks(detail.tasks, detail.drawings);
  const topRiskIssue = detail.issues.find((i) => i.status === 'open' && i.priority === 'high') ??
    detail.issues.find((i) => i.status === 'open');

  // Compute SVG Gantt date range across tasks + today
  const allDates: string[] = [detail.todayIso];
  for (const t of detail.tasks) {
    if (t.baseline_start) allDates.push(t.baseline_start);
    if (t.baseline_finish) allDates.push(t.baseline_finish);
    if (t.forecast_start) allDates.push(t.forecast_start);
    if (t.forecast_finish) allDates.push(t.forecast_finish);
  }
  allDates.sort();
  const minDate = allDates[0] ?? detail.todayIso;
  const maxDate = allDates[allDates.length - 1] ?? detail.todayIso;
  const totalSpanDays = Math.max(14, diffDaysIso(minDate, maxDate) + 7);

  const labelWidth = 175;
  const chartWidth = 620;
  const totalWidth = labelWidth + chartWidth + 24;
  const rowHeight = 46;
  const chartHeight = 36 + Math.max(1, detail.tasks.length) * rowHeight + 16;

  const xForDate = (iso: string) => {
    const offset = Math.max(0, Math.min(totalSpanDays, diffDaysIso(minDate, iso)));
    return labelWidth + (offset / totalSpanDays) * chartWidth;
  };
  const todayX = xForDate(detail.todayIso);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>{detail.cf.name}</h1>
          <p className={styles.pageSub}>
            {detail.cf.code} / {formatShortDate(detail.todayIso)} {detail.todayIso.slice(0, 4)} ·{' '}
            Baseline 0{detail.pm.baseline_version}{' '}
            {detail.pm.forecast_updated_at ? '· Forecast reviewed' : ''}
          </p>
        </div>

        <div className={styles.actions}>
          {canEdit && (
            <>
              <form action={baseAction}>
                <input type="hidden" name="pm_project_id" value={detail.pm.id} />
                <button
                  type="submit"
                  className={styles.btnOutline}
                  disabled={basePending || !baselineCheck.valid}
                >
                  {basePending ? 'Approving…' : 'Approve Baseline (100%)'}
                </button>
              </form>
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => setShowAddTask((v) => !v)}
              >
                {showAddTask ? 'Close Form' : '+ Add task'}
              </button>
            </>
          )}
        </div>
      </div>

      {[addState, baseState, fcState]
        .filter((s) => s.message)
        .map((s, i) => (
          <div key={i} className={s.ok ? styles.statusOk : styles.statusErr} role="status">
            {s.message}
          </div>
        ))}

      {!baselineCheck.valid && (
        <div className={styles.statusWarn} role="status">
          <strong>Baseline check:</strong> {baselineCheck.errors.join(' ')}
        </div>
      )}

      {/* Row 1: 4 Schedule KPI Cards (Mockup 02) */}
      <section className={styles.kpiGrid} aria-label="Schedule metrics">
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Verified progress</span>
          <strong className={styles.kpiValue}>{prog.verifiedPct}%</strong>
          <span className={styles.kpiHint}>{prog.plannedPct}% planned at this date</span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Progress variance</span>
          <strong className={`${styles.kpiValue} ${prog.variancePp < 0 ? styles.negative : styles.positive}`}>
            {prog.variancePp > 0 ? `+${prog.variancePp}` : prog.variancePp} pp
          </strong>
          <span className={styles.kpiHint}>
            {prog.variancePp < 0 ? 'Percentage points behind' : 'Percentage points ahead / on plan'}
          </span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Agreed completion</span>
          <strong className={styles.kpiValue}>
            {detail.pm.agreed_finish_date ? formatShortDate(detail.pm.agreed_finish_date) : 'Not set'}
          </strong>
          <span className={styles.kpiHint}>Original signed commitment</span>
        </article>

        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Forecast finish</span>
          <strong className={`${styles.kpiValue} ${delayDays && delayDays > 0 ? styles.negative : ''}`}>
            {detail.pm.forecast_finish_date ? formatShortDate(detail.pm.forecast_finish_date) : 'Missing'}
          </strong>
          <span className={styles.kpiHint}>
            {delayDays === null
              ? 'Forecast pending'
              : delayDays > 0
                ? `${delayDays} calendar days late`
                : 'On or ahead of commitment'}
          </span>
        </article>
      </section>

      {showAddTask && canEdit && (
        <section className={styles.panel}>
          <h2>Add Weighted Schedule Task</h2>
          <form action={addAction} className={styles.fieldGrid3}>
            <input type="hidden" name="pm_project_id" value={detail.pm.id} />
            <label className={styles.field}>
              Task Code
              <input name="task_code" required placeholder="e.g. T-08" />
            </label>
            <label className={styles.field}>
              Phase / Group
              <input name="phase_name" defaultValue="Construction" />
            </label>
            <label className={styles.field}>
              Task Title
              <input name="title" required placeholder="e.g. Roof framing installation" />
            </label>
            <label className={styles.field}>
              Approved Scope Qty
              <input name="approved_qty" inputMode="decimal" required defaultValue="1" />
            </label>
            <label className={styles.field}>
              Unit
              <select name="unit" defaultValue="lot">
                <option value="sqm">m²</option>
                <option value="lm">m</option>
                <option value="lot">lot</option>
                <option value="pcs">pcs</option>
                <option value="set">set</option>
              </select>
            </label>
            <label className={styles.field}>
              Progress Weight (%)
              <input name="weight_pct" type="number" step="0.5" min={0} max={100} defaultValue="0" />
            </label>
            <label className={styles.field}>
              Planned % at Cutoff
              <input name="planned_pct_cutoff" type="number" step="1" min={0} max={100} defaultValue="0" />
            </label>
            <label className={styles.field}>
              Predecessor Code (Optional)
              <input name="predecessor_task_code" placeholder="e.g. T-04" />
            </label>
            <label className={styles.field}>
              Drawing Sheet / Rev (Optional)
              <input name="drawing_ref" placeholder="e.g. A-02" />
            </label>
            <label className={styles.field}>
              Baseline Start
              <input name="baseline_start" type="date" defaultValue={detail.todayIso} />
            </label>
            <label className={styles.field}>
              Baseline Finish
              <input name="baseline_finish" type="date" defaultValue={detail.pm.agreed_finish_date ?? detail.todayIso} />
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', alignSelf: 'end', fontSize: '0.84rem' }}>
              <input type="checkbox" name="requires_inspection" value="true" />
              Requires inspection before Verified Complete
            </label>
            <div className={`${styles.actions} ${styles.fieldFull}`}>
              <button type="submit" className={styles.btnPrimary} disabled={addPending}>
                {addPending ? 'Adding…' : 'Add Task'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Row 2: Work Schedule SVG Gantt Chart (Mockup 02) */}
      <section className={styles.panel} aria-labelledby="gantt-heading">
        <div className={styles.panelHead}>
          <div>
            <h2 id="gantt-heading">Work schedule</h2>
            <span className={styles.kpiHint}>
              Vertical line marks today ({formatShortDate(detail.todayIso)}). Changing forecast preserves
              the signed completion date.
            </span>
          </div>
          <div className={pmStyles.ganttLegend}>
            <span>
              <i className={pmStyles.legendDot} style={{ background: '#c9c6bc' }} />
              Baseline
            </span>
            <span>
              <i className={pmStyles.legendDot} style={{ background: '#146c43' }} />
              Forecast
            </span>
            <span>
              <i className={pmStyles.legendDot} style={{ background: '#8a5612' }} />
              At risk
            </span>
          </div>
        </div>

        <div className={pmStyles.ganttWrap}>
          <svg
            viewBox={`0 0 ${totalWidth} ${chartHeight}`}
            style={{ width: '100%', minWidth: '640px', height: 'auto', display: 'block' }}
            role="img"
            aria-label="Project baseline and forecast Gantt schedule"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const x = labelWidth + frac * chartWidth;
              return (
                <line
                  key={frac}
                  x1={x}
                  y1={24}
                  x2={x}
                  y2={chartHeight - 10}
                  stroke="#eceae2"
                  strokeWidth={1}
                />
              );
            })}

            <line
              x1={todayX}
              y1={18}
              x2={todayX}
              y2={chartHeight - 8}
              stroke="#111210"
              strokeWidth={1.5}
            />
            <circle cx={todayX} cy={18} r={3.5} fill="#111210" />
            <text x={todayX + 6} y={20} fontSize={10} fontWeight={700} fill="#111210">
              Today ({formatShortDate(detail.todayIso)})
            </text>

            {detail.tasks.map((t, idx) => {
              const y = 36 + idx * rowHeight;
              const bStart = t.baseline_start ? xForDate(t.baseline_start) : labelWidth;
              const bEnd = t.baseline_finish ? Math.max(bStart + 14, xForDate(t.baseline_finish)) : bStart + 60;
              const fStart = t.forecast_start ? xForDate(t.forecast_start) : bStart;
              const fEnd = t.forecast_finish ? Math.max(fStart + 14, xForDate(t.forecast_finish)) : bEnd;
              const delayed = t.is_at_risk || (t.forecast_finish && t.baseline_finish && t.forecast_finish > t.baseline_finish);

              return (
                <g key={t.id}>
                  <text x={4} y={y + 20} fontSize={12} fontWeight={700} fill="#111210">
                    {t.phase_name || t.title.slice(0, 22)}
                  </text>
                  <text x={4} y={y + 34} fontSize={10} fill="#5b5a52">
                    {t.task_code} · {t.weight_pct}% wt
                  </text>
                  {/* Baseline gray bar */}
                  <rect
                    x={bStart}
                    y={y + 8}
                    width={Math.max(12, bEnd - bStart)}
                    height={7}
                    rx={3.5}
                    fill="#c9c6bc"
                  />
                  {/* Forecast green or at-risk amber bar */}
                  <rect
                    x={fStart}
                    y={y + 20}
                    width={Math.max(12, fEnd - fStart)}
                    height={10}
                    rx={4}
                    fill={delayed ? '#8a5612' : '#146c43'}
                  />
                </g>
              );
            })}
          </svg>
        </div>

        {/* Update Forecast Form (Preserves Agreed Finish — P05) */}
        {canEdit && (
          <form
            action={fcAction}
            className={styles.actions}
            style={{ borderTop: '1px solid #eceae2', paddingTop: '12px' }}
          >
            <input type="hidden" name="pm_project_id" value={detail.pm.id} />
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 700 }}>
              Reviewed forecast finish date:
              <input
                name="forecast_finish_date"
                type="date"
                required
                defaultValue={detail.pm.forecast_finish_date ?? detail.pm.agreed_finish_date ?? detail.todayIso}
                className={styles.input}
              />
            </label>
            <button type="submit" className={`${styles.btnDark} ${styles.btnSmall}`} disabled={fcPending}>
              {fcPending ? 'Updating…' : 'Update Forecast'}
            </button>
          </form>
        )}
      </section>

      {/* Risk Callout Banner (Mockup 02) */}
      {topRiskIssue && (
        <div
          className={styles.statusWarn}
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}
        >
          <div>
            <strong>
              {topRiskIssue.title}
              {topRiskIssue.due_date ? ` (by ${formatShortDate(topRiskIssue.due_date)})` : ''}
            </strong>
            <div>{topRiskIssue.description || `Owner: ${topRiskIssue.owner_name || 'Assigned manager'}`}</div>
          </div>
          <Link href={`/pm/${detail.pm.id}/issues`} className={`${styles.btnOutline} ${styles.btnSmall}`}>
            Open issue ›
          </Link>
        </div>
      )}

      {/* Detailed Weighted Task Table */}
      <section className={styles.panel}>
        <h2>Work Breakdown &amp; Measured Quantities (Total weight: {baselineCheck.totalWeightPct}%)</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Code &amp; Task</th>
                <th>Predecessor</th>
                <th className={styles.num}>Weight</th>
                <th className={styles.num}>Verified / Approved</th>
                <th className={styles.num}>Planned %</th>
                <th>Drawing</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {detail.tasks.map((t) => {
                const pct = t.approved_qty > 0 ? Math.round((t.verified_qty / t.approved_qty) * 100) : 0;
                const stale = outdatedDrawings.find((d) => d.taskCode === t.task_code);
                return (
                  <tr key={t.id}>
                    <td>
                      <strong>{t.task_code}</strong> · {t.title}
                      <div className={styles.kpiHint}>{t.phase_name}</div>
                    </td>
                    <td>{t.predecessor_task_code || '—'}</td>
                    <td className={styles.num}>{t.weight_pct}%</td>
                    <td className={styles.num}>
                      <strong>
                        {t.verified_qty} / {t.approved_qty} {t.unit}
                      </strong>{' '}
                      ({pct}%)
                    </td>
                    <td className={styles.num}>{t.planned_pct_cutoff}%</td>
                    <td>
                      {t.drawing_ref ? `${t.drawing_ref} ${t.drawing_rev}` : '—'}
                      {stale && (
                        <div className={styles.negative} style={{ fontSize: '0.74rem', fontWeight: 700 }}>
                          Update to {stale.currentRev}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={`${styles.badge} ${t.status === 'verified_complete' ? styles.badgeGreen : styles.badgeSlate}`}>
                        {PM_TASK_STATUS_LABELS[t.status]}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
