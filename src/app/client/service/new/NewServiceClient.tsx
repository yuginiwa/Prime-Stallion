'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import type { ProjectRow } from '@/domain/cashflow';
import type { CpMembershipRow, DangerFlag } from '@/domain/client-care';
import {
  submitServiceRequestAction,
  type ClientCareActionState,
} from '@/lib/client-care/actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: ClientCareActionState = { ok: false };

export function NewServiceClient({
  fullName,
  grants,
  projects,
}: {
  fullName: string;
  grants: CpMembershipRow[];
  projects: ProjectRow[];
}) {
  const [state, action, pending] = useActionState(submitServiceRequestAction, INIT_STATE);
  const [dangerFlag, setDangerFlag] = useState<DangerFlag>('no_danger');
  const [missingPropertyHelp, setMissingPropertyHelp] = useState(false);
  const [submissionKey] = useState(() => `svc-${Date.now()}`);

  const defaultProjectCode = grants[0]?.project_code ?? projects[0]?.code ?? '';
  const defaultProjectName = grants[0]?.project_name ?? projects[0]?.name ?? '';
  const defaultUnit = grants[0]?.unit_label ?? 'Main Unit';

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Request service</h1>
          <p className={styles.pageSub}>
            Report an issue anytime — even if warranty documents are still under review (W02). Our
            service team verifies coverage from your signed records and confirms any charge before
            work proceeds.
          </p>
        </div>
      </div>

      {/* Immediate Danger Alert (W03) — never delayed for photos, docs, or scheduling */}
      {dangerFlag === 'possible_danger' && (
        <div className={styles.statusErr} role="alert">
          <strong>POSSIBLE IMMEDIATE DANGER (W03):</strong> If anyone is at risk (electrical
          sparks, gas, structural hazard, or flooding), contact local emergency services (911)
          immediately first. Portal messages may not be read instantly — submitting below flags
          your case for urgent live escalation without requiring any photos.
        </div>
      )}

      {state.error && <div className={styles.statusErr}>{state.error}</div>}
      {state.ok && (
        <div className={styles.statusOk}>
          {state.message}{' '}
          {state.id && (
            <Link href={`/client/cases/${state.id}`} style={{ fontWeight: 800, color: 'inherit' }}>
              Track your case {state.ref} ›
            </Link>
          )}
        </div>
      )}

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Service request form</h2>
          <button
            type="button"
            className={`${styles.btnOutline} ${styles.btnSmall}`}
            onClick={() => setMissingPropertyHelp((v) => !v)}
          >
            I can&apos;t find my property
          </button>
        </div>

        {missingPropertyHelp && (
          <div className={styles.statusWarn} role="status">
            <strong>Property recovery route:</strong> Enter your project name or unit address below
            and our coordinator will verify your handover record and contact you directly. Never
            delay an urgent safety report while waiting for property lookup.
          </div>
        )}

        <form action={action} className={styles.formGrid}>
          <input type="hidden" name="submission_key" value={submissionKey} />
          <input type="hidden" name="intake_channel" value="client_portal" />
          <input type="hidden" name="reporter_name" value={fullName} />

          <label className={styles.field}>
            <span className={styles.label}>1. Project code</span>
            <input
              name="project_code"
              className={styles.input}
              defaultValue={defaultProjectCode}
              placeholder="e.g. PS-026"
              required
            />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Property name</span>
            <input
              name="project_name"
              className={styles.input}
              defaultValue={defaultProjectName}
              placeholder="Residence or building name"
              required
            />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Unit / lot</span>
            <input name="unit_label" className={styles.input} defaultValue={defaultUnit} required />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Room or common area</span>
            <input name="room_area" className={styles.input} placeholder="e.g. Ground-floor kitchen" />
          </label>

          <label className={styles.field}>
            <span className={styles.label}>2. Category</span>
            <select name="category" className={styles.select} defaultValue="Joinery / Cabinetry">
              <option value="Joinery / Cabinetry">Joinery / Cabinetry</option>
              <option value="Plumbing / Water">Plumbing / Water</option>
              <option value="Electrical / Lighting">Electrical / Lighting</option>
              <option value="Waterproofing / Roof">Waterproofing / Roof</option>
              <option value="Finishes / Tiles / Paint">Finishes / Tiles / Paint</option>
              <option value="Doors / Windows">Doors / Windows</option>
              <option value="Other">Other</option>
            </select>
          </label>

          <label className={styles.field}>
            <span className={styles.label}>Date first noticed</span>
            <input type="date" name="first_noticed_date" className={styles.input} />
          </label>

          <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
            <span className={styles.label}>Is there a possible immediate danger? (W03)</span>
            <select
              name="danger_flag"
              className={styles.select}
              value={dangerFlag}
              onChange={(e) => setDangerFlag(e.target.value as DangerFlag)}
            >
              <option value="no_danger">No immediate danger reported</option>
              <option value="possible_danger">YES — Possible immediate danger (Urgent escalation)</option>
              <option value="unclear">Unclear</option>
            </select>
          </label>

          <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
            <span className={styles.label}>Short summary of what happened</span>
            <input
              name="title"
              className={styles.input}
              placeholder="e.g. Drawer beside kitchen sink sticks when closing"
              required
            />
          </label>

          <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
            <span className={styles.label}>Description, recurrence &amp; effect on normal use</span>
            <textarea
              name="description"
              rows={3}
              className={styles.textarea}
              placeholder="Tell us what happened and when it occurs."
              required
            />
          </label>

          <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
            <span className={styles.label}>3. Optional photo / evidence caption (never required for urgent reports)</span>
            <input
              name="evidence_caption"
              className={styles.input}
              placeholder="e.g. Photo of cabinet rail misalignment (optional)"
            />
          </label>

          <label className={styles.field}>
            <span className={styles.label}>4. Preferred contact method &amp; details</span>
            <input
              name="preferred_contact"
              className={styles.input}
              placeholder="Mobile / Viber / Email"
            />
          </label>

          <label className={styles.field}>
            <span className={styles.label}>Authorized person to meet the team</span>
            <input
              name="access_authorized_person"
              className={styles.input}
              defaultValue={fullName}
            />
          </label>

          <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
            <span className={styles.label}>Restricted gate/access notes (staff-only — never share door codes or keys in chat)</span>
            <input
              name="restricted_access_notes"
              className={styles.input}
              placeholder="e.g. Register guardhouse pass 24h before visit"
            />
          </label>

          <div style={{ gridColumn: '1 / -1' }}>
            <button type="submit" className={styles.btnPrimary} disabled={pending}>
              {pending ? 'Submitting…' : '5. Review & Submit Service Request'}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
