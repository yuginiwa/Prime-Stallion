'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import type { UserRole } from '@/domain/cashflow';
import { buildCopyYesterdayDraft, type DcrWorkStatus } from '@/domain/daily-reports';
import type { DcrDataset } from '@/lib/daily-reports/dal';
import { createOrSubmitDcrAction, type DcrActionState } from '../actions';
import styles from '@/app/estimates/estimates.module.css';
import inv from '@/app/inventory/inventory.module.css';

const INIT_STATE: DcrActionState = { ok: false };
const DCR_OFFLINE_KEY = 'ps_dcr_offline_drafts_v1';

type OfflineDcr = {
  id: string;
  submissionKey: string;
  cfProjectId: string;
  projectCode: string;
  projectName: string;
  reportingArea: string;
  serviceDate: string;
  shiftCode: string;
  workStatus: string;
  noWorkReason: string;
  crewSummary: string;
  safetyStatus: string;
  taskCode: string;
  reportedQty: string;
};

function readOfflineDcrs(): OfflineDcr[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DCR_OFFLINE_KEY);
    return raw ? (JSON.parse(raw) as OfflineDcr[]) : [];
  } catch {
    return [];
  }
}

export function NewDcrClient({
  role,
  dataset,
  todayIso,
}: {
  role: UserRole;
  dataset: DcrDataset;
  todayIso: string;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [cfProjectId, setCfProjectId] = useState(dataset.projects[0]?.id ?? '');
  const [projectCode, setProjectCode] = useState(dataset.projects[0]?.code ?? '');
  const [projectName, setProjectName] = useState(dataset.projects[0]?.name ?? '');
  const [reportingArea, setReportingArea] = useState('Main Site');
  const [serviceDate, setServiceDate] = useState(todayIso);
  const [shiftCode, setShiftCode] = useState('DAY');
  const [shiftStart, setShiftStart] = useState('');
  const [shiftEnd, setShiftEnd] = useState('');
  const [crossesMidnight, setCrossesMidnight] = useState(false);
  const [workStatus, setWorkStatus] = useState<DcrWorkStatus>('work_performed');
  const [noWorkReason, setNoWorkReason] = useState('');
  const [weatherAm, setWeatherAm] = useState('');
  const [weatherPm, setWeatherPm] = useState('');
  const [crewSummary, setCrewSummary] = useState('');
  const [attendanceSheetRef, setAttendanceSheetRef] = useState('');
  const [equipmentSummary, setEquipmentSummary] = useState('');
  const [materialsSummary, setMaterialsSummary] = useState('');
  const [safetyStatus, setSafetyStatus] = useState('awaiting_confirmation');
  const [restrictedIncidentRef, setRestrictedIncidentRef] = useState('');
  const [taskCode, setTaskCode] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [reportedQty, setReportedQty] = useState('');
  const [submissionKey, setSubmissionKey] = useState(
    () => `dcr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  );
  const [copyNotice, setCopyNotice] = useState('');
  const [offlineDrafts, setOfflineDrafts] = useState<OfflineDcr[]>(readOfflineDcrs);

  const [state, action, pending] = useActionState(createOrSubmitDcrAction, INIT_STATE);

  const latestReport = dataset.reports[0] ?? null;

  // D04: Copy yesterday suggests crew/area/equipment ONLY; clears times, output, weather, safety & photos!
  const handleCopyYesterday = () => {
    if (!latestReport) return;
    const draft = buildCopyYesterdayDraft({
      projectCode: latestReport.project_code,
      reportingArea: latestReport.reporting_area,
      crewSummary: latestReport.crew_summary,
      equipmentSummary: latestReport.equipment_summary,
      openActionRefs: [],
      reportedQty: 0,
      weatherAm: latestReport.weather_am,
      safetyStatus: latestReport.safety_status,
      photoIds: [],
      signedBy: latestReport.prepared_by,
    });
    setReportingArea(draft.reportingArea);
    setCrewSummary(draft.suggestedCrewSummary);
    setEquipmentSummary(draft.suggestedEquipmentSummary);
    setShiftStart(draft.shiftStart);
    setShiftEnd(draft.shiftEnd);
    setWeatherAm(draft.weatherAm);
    setWeatherPm(draft.weatherPm);
    setSafetyStatus(draft.safetyStatus);
    setReportedQty('');
    setCopyNotice(
      `Suggested area, crew, and equipment from ${latestReport.report_ref}. Actual times, quantities, weather, and safety declaration cleared (D04).`,
    );
  };

  const saveOffline = () => {
    const item: OfflineDcr = {
      id: `off-${Date.now()}`,
      submissionKey,
      cfProjectId,
      projectCode,
      projectName,
      reportingArea,
      serviceDate,
      shiftCode,
      workStatus,
      noWorkReason,
      crewSummary,
      safetyStatus,
      taskCode,
      reportedQty,
    };
    const next = [item, ...offlineDrafts];
    setOfflineDrafts(next);
    try {
      window.localStorage.setItem(DCR_OFFLINE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setSubmissionKey(`dcr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  };

  const discardOffline = (id: string) => {
    const next = offlineDrafts.filter((d) => d.id !== id);
    setOfflineDrafts(next);
    try {
      window.localStorage.setItem(DCR_OFFLINE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Log daily construction shift</h1>
          <p className={styles.pageSub}>
            One official report per project, area, local service date, and shift (D01). Opening the
            same slot joins the existing shift record.
          </p>
        </div>

        <div className={styles.actions}>
          {latestReport && (
            <button type="button" className={styles.btnOutline} onClick={handleCopyYesterday}>
              Copy yesterday’s crew &amp; equipment
            </button>
          )}
          <Link href="/daily-reports" className={styles.btnOutline}>
            ‹ Back to Inbox
          </Link>
        </div>
      </div>

      {copyNotice && <div className={styles.statusOk}>{copyNotice}</div>}
      {state.error && <div className={styles.statusErr}>{state.error}</div>}
      {state.ok && (
        <div className={styles.statusOk}>
          {state.message}{' '}
          {state.reportId && (
            <Link href={`/daily-reports/${state.reportId}`} style={{ fontWeight: 800, color: 'inherit' }}>
              Open report ›
            </Link>
          )}
        </div>
      )}

      {/* Offline Saved-on-Device Queue (D13) */}
      {offlineDrafts.length > 0 && (
        <section className={styles.panel} style={{ marginBottom: '18px' }}>
          <div className={styles.panelHead}>
            <h2>
              Saved on device <span className={inv.syncBadge}>Waiting to sync ({offlineDrafts.length})</span>
            </h2>
          </div>
          <div style={{ display: 'grid', gap: '8px' }}>
            {offlineDrafts.map((d) => (
              <form
                key={d.id}
                action={async (fd) => {
                  await action(fd);
                  discardOffline(d.id);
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
                <input type="hidden" name="submission_key" value={d.submissionKey} />
                <input type="hidden" name="cf_project_id" value={d.cfProjectId} />
                <input type="hidden" name="project_code" value={d.projectCode} />
                <input type="hidden" name="project_name" value={d.projectName} />
                <input type="hidden" name="reporting_area" value={d.reportingArea} />
                <input type="hidden" name="service_date" value={d.serviceDate} />
                <input type="hidden" name="shift_code" value={d.shiftCode} />
                <input type="hidden" name="work_status" value={d.workStatus} />
                <input type="hidden" name="no_work_reason" value={d.noWorkReason} />
                <input type="hidden" name="crew_summary" value={d.crewSummary} />
                <input type="hidden" name="safety_status" value={d.safetyStatus} />
                <input type="hidden" name="task_code" value={d.taskCode} />
                <input type="hidden" name="reported_qty" value={d.reportedQty} />
                <input type="hidden" name="submit_now" value="false" />
                <div style={{ fontSize: '0.86rem' }}>
                  <strong>{d.projectCode}</strong> · {d.reportingArea} · {d.serviceDate} ({d.shiftCode})
                </div>
                <div className={styles.actions}>
                  <button type="submit" className={`${styles.btnPrimary} ${styles.btnSmall}`} disabled={!canEdit}>
                    Sync Draft
                  </button>
                  <button
                    type="button"
                    className={`${styles.btnOutline} ${styles.btnSmall}`}
                    onClick={() => discardOffline(d.id)}
                  >
                    Discard
                  </button>
                </div>
              </form>
            ))}
          </div>
        </section>
      )}

      <form
        action={async (fd) => {
          await action(fd);
          setSubmissionKey(`dcr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
        }}
        className={styles.panel}
        style={{ display: 'grid', gap: '20px' }}
      >
        <input type="hidden" name="submission_key" value={submissionKey} />
        <input type="hidden" name="crosses_midnight" value={crossesMidnight ? 'true' : 'false'} />

        {/* Step 1: Confirm Site, Date & Shift */}
        <div>
          <h2 style={{ marginTop: 0 }}>1. Confirm site, date &amp; shift</h2>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              <span className={styles.label}>Active project</span>
              <select
                name="cf_project_id"
                className={styles.select}
                value={cfProjectId}
                onChange={(e) => {
                  const id = e.target.value;
                  setCfProjectId(id);
                  const found = dataset.projects.find((p) => p.id === id);
                  if (found) {
                    setProjectCode(found.code);
                    setProjectName(found.name);
                  }
                }}
              >
                <option value="">Select project or enter manually</option>
                {dataset.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Project code</span>
              <input
                name="project_code"
                className={styles.input}
                value={projectCode}
                onChange={(e) => setProjectCode(e.target.value)}
                placeholder="e.g. PS-001"
                required
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Project name</span>
              <input
                name="project_name"
                className={styles.input}
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Project name"
                required
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Reporting area / zone</span>
              <input
                name="reporting_area"
                className={styles.input}
                value={reportingArea}
                onChange={(e) => setReportingArea(e.target.value)}
                required
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Service date (Asia/Manila)</span>
              <input
                type="date"
                name="service_date"
                className={styles.input}
                value={serviceDate}
                onChange={(e) => setServiceDate(e.target.value)}
                required
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Shift</span>
              <select
                name="shift_code"
                className={styles.select}
                value={shiftCode}
                onChange={(e) => setShiftCode(e.target.value)}
              >
                <option value="DAY">Day shift</option>
                <option value="NIGHT">Night shift</option>
                <option value="SWING">Swing shift</option>
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Shift start (24h HH:MM)</span>
              <input
                name="shift_start"
                className={styles.input}
                value={shiftStart}
                onChange={(e) => setShiftStart(e.target.value)}
                placeholder="08:00"
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Shift end (24h HH:MM)</span>
              <input
                name="shift_end"
                className={styles.input}
                value={shiftEnd}
                onChange={(e) => setShiftEnd(e.target.value)}
                placeholder="17:00"
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Work status</span>
              <select
                name="work_status"
                className={styles.select}
                value={workStatus}
                onChange={(e) => setWorkStatus(e.target.value as DcrWorkStatus)}
              >
                <option value="work_performed">Work performed</option>
                <option value="partial_shutdown">Partial shutdown</option>
                <option value="no_work">No work today (D02 / D24)</option>
              </select>
            </label>
          </div>
          <label style={{ display: 'inline-flex', gap: '6px', alignItems: 'center', marginTop: '8px', fontSize: '0.86rem' }}>
            <input
              type="checkbox"
              checked={crossesMidnight}
              onChange={(e) => setCrossesMidnight(e.target.checked)}
            />
            Overnight shift ends next morning (anchored to start service date — D03)
          </label>
          {workStatus === 'no_work' && (
            <label className={styles.field} style={{ marginTop: '10px' }}>
              <span className={styles.label}>Reason for no work today (required for no-work slot)</span>
              <input
                name="no_work_reason"
                className={styles.input}
                value={noWorkReason}
                onChange={(e) => setNoWorkReason(e.target.value)}
                placeholder="e.g. Heavy rain cancelled outdoor masonry; deliveries and safety still logged below"
                required
              />
            </label>
          )}
        </div>

        {/* Step 2: Resources, Conditions & Explicit Safety Declaration */}
        <div style={{ borderTop: '1px solid #e2e0d7', paddingTop: '16px' }}>
          <h2 style={{ marginTop: 0 }}>2. Crew, equipment, weather &amp; safety</h2>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              <span className={styles.label}>Crew by trade (no pay rates)</span>
              <input
                name="crew_summary"
                className={styles.input}
                value={crewSummary}
                onChange={(e) => setCrewSummary(e.target.value)}
                placeholder="e.g. 3 masons, 3 helpers"
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Attendance sheet ID</span>
              <input
                name="attendance_sheet_ref"
                className={styles.input}
                value={attendanceSheetRef}
                onChange={(e) => setAttendanceSheetRef(e.target.value)}
                placeholder="e.g. AT-16-D"
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Equipment used &amp; hours</span>
              <input
                name="equipment_summary"
                className={styles.input}
                value={equipmentSummary}
                onChange={(e) => setEquipmentSummary(e.target.value)}
                placeholder="e.g. 1 mixer (5.5h)"
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Material / delivery reference IDs</span>
              <input
                name="materials_summary"
                className={styles.input}
                value={materialsSummary}
                onChange={(e) => setMaterialsSummary(e.target.value)}
                placeholder="Reference Inventory / PO IDs (no stock issued here)"
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Morning conditions</span>
              <input
                name="weather_am"
                className={styles.input}
                value={weatherAm}
                onChange={(e) => setWeatherAm(e.target.value)}
                placeholder="Clear / light rain / overcast"
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Afternoon conditions</span>
              <input
                name="weather_pm"
                className={styles.input}
                value={weatherPm}
                onChange={(e) => setWeatherPm(e.target.value)}
                placeholder="Dry / sunny"
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Explicit safety declaration (required to submit)</span>
              <select
                name="safety_status"
                className={styles.select}
                value={safetyStatus}
                onChange={(e) => setSafetyStatus(e.target.value)}
              >
                <option value="awaiting_confirmation">Awaiting confirmation (Draft only)</option>
                <option value="none_reported">No incident reported</option>
                <option value="restricted_event_logged">Restricted incident logged (link ref only)</option>
              </select>
            </label>
            {safetyStatus === 'restricted_event_logged' && (
              <label className={styles.field}>
                <span className={styles.label}>Restricted incident reference ID (no medical/personal names)</span>
                <input
                  name="restricted_incident_ref"
                  className={styles.input}
                  value={restrictedIncidentRef}
                  onChange={(e) => setRestrictedIncidentRef(e.target.value)}
                  placeholder="INC-2026-001"
                  required
                />
              </label>
            )}
          </div>
        </div>

        {/* Step 3: Incremental Work Measured Today */}
        {workStatus !== 'no_work' && (
          <div style={{ borderTop: '1px solid #e2e0d7', paddingTop: '16px' }}>
            <h2 style={{ marginTop: 0 }}>3. New work measured today (incremental quantity only)</h2>
            <div className={styles.formGrid}>
              <label className={styles.field}>
                <span className={styles.label}>Task / BOQ code</span>
                <input
                  name="task_code"
                  className={styles.input}
                  value={taskCode}
                  onChange={(e) => setTaskCode(e.target.value)}
                  placeholder="e.g. MAS-01"
                />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Task description</span>
                <input
                  name="task_title"
                  className={styles.input}
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g. Exterior masonry wall"
                />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Exact wall / floor section (prevents double claim)</span>
                <input name="exact_section" className={styles.input} placeholder="e.g. Ground floor east wall Grid A-C" />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Unit</span>
                <input name="unit" className={styles.input} defaultValue="m2" />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Daily target</span>
                <input type="number" step="0.01" name="daily_target_qty" className={styles.input} placeholder="12" />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Approved task scope</span>
                <input type="number" step="0.01" name="approved_scope_qty" className={styles.input} placeholder="200" />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Prior verified balance</span>
                <input type="number" step="0.01" name="prior_verified_qty" className={styles.input} placeholder="30" />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Enter new quantity installed today</span>
                <input
                  type="number"
                  step="0.01"
                  name="reported_qty"
                  className={styles.input}
                  value={reportedQty}
                  onChange={(e) => setReportedQty(e.target.value)}
                  placeholder="10"
                />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Drawing &amp; revision</span>
                <input name="drawing_ref" className={styles.input} placeholder="A-02 Rev 01" />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Measurement &amp; photo references</span>
                <input name="evidence_refs" className={styles.input} placeholder="M-01, P-01, P-02" />
              </label>
            </div>
          </div>
        )}

        {/* Step 4: Disruptions, Events & Tomorrow's Plan */}
        <div style={{ borderTop: '1px solid #e2e0d7', paddingTop: '16px' }}>
          <h2 style={{ marginTop: 0 }}>4. Site event / disruption &amp; tomorrow’s plan</h2>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              <span className={styles.label}>Event or follow-up type (optional)</span>
              <select name="event_type" className={styles.select} defaultValue="">
                <option value="">— None —</option>
                <option value="weather_disruption">Weather disruption</option>
                <option value="delivery_delay">Delivery delay / supplier follow-up</option>
                <option value="equipment_downtime">Equipment downtime</option>
                <option value="inspection">Inspection / quality check</option>
                <option value="instruction">Site instruction / RFI</option>
                <option value="open_action">Open follow-up action</option>
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Interruption start / end (HH:MM)</span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input name="event_start" className={styles.input} placeholder="10:30" />
                <input name="event_end" className={styles.input} placeholder="11:00" />
              </div>
            </label>
            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Event details / required follow-up</span>
              <input name="event_desc" className={styles.input} placeholder="Describe rain stoppage, delivery issue, or action item" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Action owner</span>
              <input name="event_owner" className={styles.input} placeholder="Buyer / Site Engineer / Foreman" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Action due date</span>
              <input type="date" name="event_due" className={styles.input} />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Tomorrow’s planned task &amp; section</span>
              <input name="tomorrow_task" className={styles.input} placeholder="Next work section after drawing check" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Tomorrow’s proposed target</span>
              <input name="tomorrow_target" className={styles.input} placeholder="e.g. 12 m²" />
            </label>
          </div>
        </div>

        {/* Submit / Save Draft / Save Offline */}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', paddingTop: '8px' }}>
          <button
            type="submit"
            name="submit_now"
            value="true"
            className={styles.btnPrimary}
            disabled={!canEdit || pending}
          >
            {pending ? 'Submitting…' : 'Submit Report for Engineer Verification'}
          </button>
          <button
            type="submit"
            name="submit_now"
            value="false"
            className={styles.btnOutline}
            disabled={!canEdit || pending}
          >
            Save Draft
          </button>
          <button
            type="button"
            className={styles.btnOutline}
            onClick={saveOffline}
            disabled={!projectCode}
          >
            Save on Device (Offline — D13)
          </button>
        </div>
      </form>
    </>
  );
}
