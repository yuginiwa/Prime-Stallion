'use client';

import { useActionState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import type { AsWorkOrderRow } from '@/domain/client-care';
import {
  updateWorkOrderOutcomeAction,
  type ClientCareActionState,
} from '@/lib/client-care/actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: ClientCareActionState = { ok: false };

export function WorkOrderTechClient({
  role,
  workOrder,
  caseRef,
  accessContact,
  symptom,
}: {
  role: UserRole;
  workOrder: AsWorkOrderRow;
  caseRef: string;
  accessContact: string;
  symptom: string;
}) {
  const canUpdate = role === 'admin' || role === 'encoder' || workOrder.access_active;
  const [state, action, pending] = useActionState(updateWorkOrderOutcomeAction, INIT_STATE);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>
            {workOrder.wo_ref} · {workOrder.project_code} ({workOrder.unit_label})
          </h1>
          <p className={styles.pageSub}>
            Limited technician view (W11): unrelated invoices, internal disputes, and other units
            are hidden. Visit-only access closes automatically on completion.
          </p>
        </div>

        <div className={styles.actions}>
          <a
            href={`/api/client-care/forms/visit-record?id=${workOrder.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnOutline}
          >
            Print Form 04 Service Visit
          </a>
        </div>
      </div>

      {state.error && <div className={styles.statusErr}>{state.error}</div>}
      {state.ok && <div className={styles.statusOk}>{state.message}</div>}

      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Visit type &amp; status</span>
          <strong className={styles.kpiValue} style={{ textTransform: 'capitalize' }}>
            {workOrder.visit_type} · {workOrder.appointment_status}
          </strong>
          <span className={styles.kpiHint}>
            {formatShortDate(workOrder.slot_date)} · {workOrder.slot_window} Manila
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Assigned team</span>
          <strong className={styles.kpiValue}>{workOrder.assigned_tech_name}</strong>
          <span className={styles.kpiHint}>
            Case {caseRef} · Access contact: {accessContact || 'Coordinator'}
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Authorized scope</span>
          <strong className={styles.kpiValue} style={{ fontSize: '1rem' }}>
            {workOrder.authorized_scope || 'Inspection only (W08)'}
          </strong>
          <span className={styles.kpiHint}>
            Approval ref: {workOrder.approval_ref || 'None — stop before extra work'}
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Linked parts &amp; time (W17)</span>
          <strong className={styles.kpiValue}>
            {workOrder.parts_refs.length} / {workOrder.time_refs.length}
          </strong>
          <span className={styles.kpiHint}>Inventory / Attendance refs (zero duplicate posting)</span>
        </article>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Reported symptom &amp; field outcome (Form 04)</h2>
        </div>
        <p style={{ marginTop: 0, color: '#3f3e37' }}>
          <strong>Reported symptom:</strong> {symptom || 'See work order scope.'}
        </p>

        {canUpdate ? (
          <form action={action} className={styles.formGrid}>
            <input type="hidden" name="work_order_id" value={workOrder.id} />
            <input type="hidden" name="case_id" value={workOrder.case_id} />

            <label className={styles.field}>
              <span className={styles.label}>Visit outcome status</span>
              <select
                name="appointment_status"
                className={styles.select}
                defaultValue={workOrder.appointment_status}
              >
                <option value="confirmed">In progress / Confirmed</option>
                <option value="completed">Visit completed</option>
                <option value="no_access">No site access</option>
                <option value="rescheduled">Rescheduled</option>
              </select>
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Inventory part movement ref (optional, W17)</span>
              <input name="part_ref" className={styles.input} placeholder="e.g. ISS-0042" />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Attendance / time ref (optional, W17)</span>
              <input name="time_ref" className={styles.input} placeholder="e.g. ATT-2027-0217" />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Client visit acknowledgment name (separate from resolution)</span>
              <input
                name="visit_acknowledged_by"
                className={styles.input}
                defaultValue={workOrder.visit_acknowledged_by}
                placeholder="Homeowner / rep present"
              />
            </label>

            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Field findings &amp; component checked</span>
              <textarea
                name="findings"
                rows={2}
                className={styles.textarea}
                defaultValue={workOrder.findings}
                required
              />
            </label>

            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Checks completed &amp; result</span>
              <input
                name="checks_completed"
                className={styles.input}
                defaultValue={workOrder.checks_completed}
                placeholder="e.g. Drawer rail aligned and tested 10 open/close cycles"
              />
            </label>

            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Remaining work or parts still needed (leave blank if complete, W10)</span>
              <input
                name="remaining_work"
                className={styles.input}
                defaultValue={workOrder.remaining_work}
                placeholder="If non-empty, case stays open automatically"
              />
            </label>

            <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.label}>Client-visible visit summary</span>
              <textarea
                name="client_visible_notes"
                rows={2}
                className={styles.textarea}
                defaultValue={workOrder.client_visible_notes}
              />
            </label>

            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={pending}>
                {pending ? 'Saving…' : 'Save Visit Record'}
              </button>
            </div>
          </form>
        ) : (
          <p className={styles.pageSub}>Visit-only access has ended for this completed work order.</p>
        )}
      </section>
    </>
  );
}
