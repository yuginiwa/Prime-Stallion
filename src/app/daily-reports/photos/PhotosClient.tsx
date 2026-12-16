'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import {
  buildEvidenceDownloadFilename,
  type DcrEvidenceCategory,
} from '@/domain/daily-reports';
import type { DcrDataset } from '@/lib/daily-reports/dal';
import {
  registerEvidenceAction,
  toggleClientApprovedEvidenceAction,
  type DcrActionState,
} from '../actions';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: DcrActionState = { ok: false };

const CATEGORIES: Array<{ value: DcrEvidenceCategory; label: string }> = [
  { value: 'before', label: 'Before work' },
  { value: 'during', label: 'During work' },
  { value: 'after', label: 'After completion' },
  { value: 'measurement', label: 'Measurement / Tape' },
  { value: 'drawing', label: 'Drawing / Mark-up' },
  { value: 'delivery', label: 'Delivery / Material' },
  { value: 'inspection', label: 'Inspection / Hold point' },
];

export function PhotosClient({
  role,
  dataset,
}: {
  role: UserRole;
  dataset: DcrDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';

  const [showRegister, setShowRegister] = useState(false);
  const [selectedReportId, setSelectedReportId] = useState(dataset.reports[0]?.id ?? '');
  const [projectFilter, setProjectFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | DcrEvidenceCategory>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'internal' | 'client'>('all');
  const [search, setSearch] = useState('');

  const [regState, regAction, regPending] = useActionState(registerEvidenceAction, INIT_STATE);
  const [togState, togAction, togPending] = useActionState(
    toggleClientApprovedEvidenceAction,
    INIT_STATE,
  );

  const reportById = new Map(dataset.reports.map((r) => [r.id, r]));
  const selectedReport = reportById.get(selectedReportId) ?? null;

  const projectCodes = Array.from(
    new Set([
      ...dataset.evidence.map((e) => e.project_code).filter(Boolean),
      ...dataset.reports.map((r) => r.project_code).filter(Boolean),
    ]),
  ).sort();

  const visibleEvidence = dataset.evidence.filter((ev) => {
    if (projectFilter && ev.project_code !== projectFilter) return false;
    if (categoryFilter !== 'all' && ev.category !== categoryFilter) return false;
    if (visibilityFilter === 'client' && !ev.client_approved_derivative) return false;
    if (visibilityFilter === 'internal' && ev.client_approved_derivative) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    const rep = reportById.get(ev.report_id);
    return `${ev.evidence_ref} ${ev.project_code} ${ev.task_code} ${ev.zone_code} ${ev.caption} ${ev.original_filename} ${rep?.report_ref ?? ''}`
      .toLowerCase()
      .includes(q);
  });

  const clientApprovedCount = dataset.evidence.filter((e) => e.client_approved_derivative).length;
  const incompleteUploadCount = dataset.evidence.filter((e) => e.upload_status !== 'uploaded').length;

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Evidence &amp; photo log</h1>
          <p className={styles.pageSub}>
            Controlled site diary evidence register. Every photo starts internal-only until
            explicitly reviewed and approved as a client-safe derivative (D20). Failed or pending
            uploads isolate only their linked claim lines (D14).
          </p>
        </div>

        <div className={styles.actions}>
          {canEdit && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => setShowRegister((v) => !v)}
            >
              {showRegister ? 'Close Form' : '+ Register Evidence'}
            </button>
          )}
          <Link href="/daily-reports/exports" className={styles.btnOutline}>
            Client Releases ›
          </Link>
        </div>
      </div>

      {!dataset.schemaReady && (
        <div className={styles.statusWarn} role="status">
          <strong>Database migration required:</strong> Run{' '}
          <code>supabase/migrations/013_daily_reports_schema.sql</code> in Supabase SQL Editor to
          enable the evidence log.
        </div>
      )}

      {regState.error && <div className={styles.statusErr}>{regState.error}</div>}
      {regState.ok && <div className={styles.statusOk}>{regState.message}</div>}
      {togState.error && <div className={styles.statusErr}>{togState.error}</div>}
      {togState.ok && <div className={styles.statusOk}>{togState.message}</div>}

      {/* KPI Strip */}
      <section className={styles.kpiGrid}>
        <article className={`${styles.panel} ${styles.panelDark}`}>
          <span className={styles.kpiLabel}>Evidence records</span>
          <strong className={styles.kpiValue}>{dataset.evidence.length}</strong>
          <span className={styles.kpiHint}>
            Across {projectCodes.length} project(s)
          </span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Client-approved derivatives</span>
          <strong className={styles.kpiValue}>{clientApprovedCount}</strong>
          <span className={styles.kpiHint}>Explicitly cleared for Client A4 PDF (D20)</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Internal-only photos</span>
          <strong className={styles.kpiValue}>
            {Math.max(0, dataset.evidence.length - clientApprovedCount)}
          </strong>
          <span className={styles.kpiHint}>Hidden from all external client updates</span>
        </article>
        <article className={styles.panel}>
          <span className={styles.kpiLabel}>Pending / failed uploads</span>
          <strong className={styles.kpiValue}>{incompleteUploadCount}</strong>
          <span className={styles.kpiHint}>Held on linked claim lines only (D14)</span>
        </article>
      </section>

      {/* Register Evidence Form */}
      {showRegister && canEdit && (
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Register shift evidence</h2>
          </div>

          {dataset.reports.length === 0 ? (
            <p className={styles.pageSub}>
              No shift reports exist yet.{' '}
              <Link href="/daily-reports/new" style={{ fontWeight: 700, color: '#111210' }}>
                Log a shift report first ›
              </Link>
            </p>
          ) : (
            <form
              action={async (fd) => {
                await regAction(fd);
                setShowRegister(false);
              }}
              className={styles.formGrid}
            >
              <label className={styles.field}>
                <span className={styles.label}>Daily report</span>
                <select
                  name="report_id"
                  className={styles.select}
                  value={selectedReportId}
                  onChange={(e) => setSelectedReportId(e.target.value)}
                  required
                >
                  {dataset.reports.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.report_ref} · {r.project_code} · {r.service_date} ({r.shift_code})
                    </option>
                  ))}
                </select>
              </label>

              <input
                type="hidden"
                name="project_code"
                value={selectedReport?.project_code ?? ''}
              />

              <label className={styles.field}>
                <span className={styles.label}>Category</span>
                <select name="category" className={styles.select} defaultValue="after">
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Task code</span>
                <input
                  name="task_code"
                  className={styles.input}
                  placeholder="e.g. MAS-01"
                  required
                />
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Floor / zone code</span>
                <input
                  name="zone_code"
                  className={styles.input}
                  placeholder="e.g. GF-EAST"
                  defaultValue={selectedReport?.reporting_area ?? ''}
                  required
                />
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Original file name</span>
                <input
                  name="original_filename"
                  className={styles.input}
                  placeholder="e.g. IMG_2048.jpg"
                />
              </label>

              <label className={styles.field} style={{ gridColumn: '1 / -1' }}>
                <span className={styles.label}>Location &amp; evidence caption</span>
                <input
                  name="caption"
                  className={styles.input}
                  placeholder="e.g. East perimeter CHB wall Grid A-C after grouting and plumb check"
                  required
                />
              </label>

              <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <button type="submit" className={styles.btnPrimary} disabled={regPending}>
                  {regPending ? 'Registering…' : 'Register Private Evidence'}
                </button>
                <span style={{ fontSize: '0.82rem', color: '#5b5a52' }}>
                  Saved as internal-only by default (client approval requires separate PM review).
                </span>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Filters & Register Table */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Evidence register ({visibleEvidence.length})</h2>
        </div>

        <div className={styles.filterBar} style={{ marginBottom: '14px' }}>
          <select
            className={styles.select}
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            aria-label="Filter by project"
            style={{ maxWidth: '180px' }}
          >
            <option value="">All projects</option>
            {projectCodes.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>

          <select
            className={styles.select}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | DcrEvidenceCategory)}
            aria-label="Filter by category"
            style={{ maxWidth: '190px' }}
          >
            <option value="all">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            className={styles.select}
            value={visibilityFilter}
            onChange={(e) =>
              setVisibilityFilter(e.target.value as 'all' | 'internal' | 'client')
            }
            aria-label="Filter by client visibility"
            style={{ maxWidth: '190px' }}
          >
            <option value="all">All visibility</option>
            <option value="client">Client-approved only</option>
            <option value="internal">Internal-only</option>
          </select>

          <input
            type="search"
            className={styles.input}
            placeholder="Search ref, task, zone, caption…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ maxWidth: '280px' }}
          />
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Ref &amp; Report</th>
                <th>Task · Zone · Category</th>
                <th>Caption &amp; Controlled Download Name</th>
                <th>Upload</th>
                <th>Client Derivative (D20)</th>
              </tr>
            </thead>
            <tbody>
              {visibleEvidence.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '24px', color: '#6b685d' }}>
                    No site evidence registered yet. Use <strong>+ Register Evidence</strong> after
                    logging a shift report.
                  </td>
                </tr>
              ) : (
                visibleEvidence.map((ev, idx) => {
                  const rep = reportById.get(ev.report_id);
                  const extMatch = ev.original_filename.split('.').pop();
                  const controlledFilename = buildEvidenceDownloadFilename({
                    projectCode: ev.project_code || rep?.project_code || 'PS',
                    serviceDate: rep?.service_date ?? ev.created_at.slice(0, 10),
                    shiftCode: rep?.shift_code ?? 'DAY',
                    taskCode: ev.task_code || 'GEN',
                    zoneCode: ev.zone_code || rep?.reporting_area || 'SITE',
                    category: ev.category,
                    seqNo: idx + 1,
                    ext: extMatch && extMatch !== ev.original_filename ? extMatch : 'jpg',
                  });

                  return (
                    <tr key={ev.id}>
                      <td>
                        <strong>{ev.evidence_ref}</strong>
                        <div style={{ fontSize: '0.76rem', color: '#6b685d' }}>
                          {rep ? (
                            <Link
                              href={`/daily-reports/${rep.id}`}
                              style={{ color: '#1c4e80', textDecoration: 'none', fontWeight: 700 }}
                            >
                              {rep.report_ref}
                            </Link>
                          ) : (
                            ev.project_code
                          )}{' '}
                          {rep ? `· ${formatShortDate(rep.service_date)}` : ''}
                        </div>
                      </td>
                      <td>
                        <strong>
                          {ev.task_code || 'General'} · {ev.zone_code || 'Site'}
                        </strong>
                        <div style={{ fontSize: '0.76rem', color: '#5b5a52', textTransform: 'capitalize' }}>
                          {ev.category}
                        </div>
                      </td>
                      <td>
                        <div>{ev.caption}</div>
                        <div
                          style={{
                            fontSize: '0.74rem',
                            color: '#6b685d',
                            fontFamily: 'monospace',
                            marginTop: '3px',
                          }}
                        >
                          {controlledFilename}
                        </div>
                      </td>
                      <td>
                        <strong
                          style={{
                            color: ev.upload_status === 'uploaded' ? '#166534' : '#b42318',
                            textTransform: 'capitalize',
                          }}
                        >
                          {ev.upload_status}
                        </strong>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span
                            style={{
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              color: ev.client_approved_derivative ? '#166534' : '#5b5a52',
                            }}
                          >
                            {ev.client_approved_derivative ? 'Client-approved' : 'Internal only'}
                          </span>
                          {isAdmin && (
                            <form action={togAction}>
                              <input type="hidden" name="evidence_id" value={ev.id} />
                              <input
                                type="hidden"
                                name="approved"
                                value={ev.client_approved_derivative ? 'false' : 'true'}
                              />
                              <button
                                type="submit"
                                className={`${styles.btnOutline} ${styles.btnSmall}`}
                                disabled={togPending}
                              >
                                {ev.client_approved_derivative ? 'Revoke' : 'Approve for Client'}
                              </button>
                            </form>
                          )}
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
