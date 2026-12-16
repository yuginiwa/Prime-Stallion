'use client';

import { useActionState, useState, useTransition } from 'react';
import { formatPhp, type UserRole } from '@/domain/cashflow';
import {
  PACKAGE_LABELS,
  PROJECT_TYPE_META,
  SPACE_TYPE_LABELS,
  type EstimatePackage,
  type EstimateProjectType,
  type EstimateSpaceType,
  type RateVersionRow,
  type RateVersionStatus,
} from '@/domain/estimates';
import {
  createRateVersionAction,
  updateRateStatusAction,
  type EstimateActionResult,
} from '../../actions';
import styles from '../../estimates.module.css';

const initialResult: EstimateActionResult = { ok: false, message: '' };

export function RatesManagerClient({
  role,
  rates,
  todayIso,
  schemaReady,
}: {
  role: UserRole;
  rates: RateVersionRow[];
  todayIso: string;
  schemaReady: boolean;
}) {
  const isAdmin = role === 'admin';
  const [showAdd, setShowAdd] = useState(false);
  const [expandedRateId, setExpandedRateId] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<{ ok: boolean; message: string } | null>(
    null,
  );
  const [isUpdating, startUpdate] = useTransition();

  const [createState, createAction, createPending] = useActionState(
    createRateVersionAction,
    initialResult,
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Rate Library &amp; Finish Specifications</h1>
          <p className={styles.pageSub}>
            Earlier reference rates start as <strong>inactive examples</strong>. Publishing an
            approved version applies to new calculations without altering saved historical
            revisions.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={() => setShowAdd((v) => !v)}
          >
            {showAdd ? 'Close Form' : '+ Add Approved Rate'}
          </button>
        )}
      </div>

      {!schemaReady && (
        <div className={styles.statusWarn} role="status">
          Showing built-in inactive sample rates. Run{' '}
          <code>supabase/migrations/004_estimates_schema.sql</code> in Supabase SQL Editor to
          publish and manage live rate versions.
        </div>
      )}

      {createState.message && (
        <div className={createState.ok ? styles.statusOk : styles.statusErr} role="status">
          {createState.message}
        </div>
      )}
      {statusFeedback && (
        <div className={statusFeedback.ok ? styles.statusOk : styles.statusErr} role="status">
          {statusFeedback.message}
        </div>
      )}

      {showAdd && isAdmin && (
        <section className={styles.panel} aria-labelledby="new-rate-heading">
          <h2 id="new-rate-heading">Publish New Selling Rate Version</h2>
          <form action={createAction} className={styles.fieldGrid}>
            <label className={styles.field}>
              Rate Code
              <input name="code" required maxLength={48} placeholder="e.g. SILANG-STD-2026" />
            </label>
            <label className={styles.field}>
              Display Name
              <input
                name="display_name"
                required
                maxLength={120}
                placeholder="e.g. Standard Finish — Silang 2026"
              />
            </label>
            <label className={styles.field}>
              Package
              <select name="package_name" defaultValue="standard">
                {(Object.keys(PACKAGE_LABELS) as EstimatePackage[]).map((pkg) => (
                  <option key={pkg} value={pkg}>
                    {PACKAGE_LABELS[pkg]}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              Project Type
              <select name="project_type" defaultValue="residential_new">
                {(Object.keys(PROJECT_TYPE_META) as EstimateProjectType[]).map((pt) => (
                  <option key={pt} value={pt}>
                    {PROJECT_TYPE_META[pt].label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              Space Type
              <select name="space_type" defaultValue="enclosed">
                {(Object.keys(SPACE_TYPE_LABELS) as EstimateSpaceType[]).map((st) => (
                  <option key={st} value={st}>
                    {SPACE_TYPE_LABELS[st]}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              Unit
              <select name="unit" defaultValue="sqm">
                <option value="sqm">Per m² (sqm)</option>
                <option value="lm">Per linear metre (lm)</option>
                <option value="lot">Per lot</option>
                <option value="unit">Per unit</option>
              </select>
            </label>
            <label className={styles.field}>
              Province Coverage
              <input name="province" defaultValue="Cavite" placeholder="Cavite or All" />
            </label>
            <label className={styles.field}>
              Municipality (Leave blank for province-wide coverage)
              <input name="municipality" placeholder="e.g. Silang, Dasmariñas" />
            </label>
            <label className={styles.field}>
              Selling Rate (PHP)
              <input name="rate_php" inputMode="decimal" required placeholder="e.g. 28000" />
            </label>
            <label className={styles.field}>
              Effective Date
              <input name="effective_from" type="date" required defaultValue={todayIso} />
            </label>
            <label className={styles.field}>
              Initial Status
              <select name="status" defaultValue="approved">
                <option value="approved">Approved (live for new calculations)</option>
                <option value="inactive_example">Inactive Example</option>
              </select>
            </label>
            <label className={styles.field}>
              Notes / Coverage Conditions
              <input name="notes" placeholder="Optional inclusions or conditions" />
            </label>
            <div className={`${styles.actions} ${styles.fieldFull}`}>
              <button type="submit" className={styles.btnPrimary} disabled={createPending}>
                {createPending ? 'Saving…' : 'Save Rate Version'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className={styles.panel}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Code &amp; Package</th>
                <th>Project &amp; Space</th>
                <th>Coverage</th>
                <th className={styles.num}>Selling Rate</th>
                <th>Effective</th>
                <th>Status</th>
                <th>Specs &amp; Actions</th>
              </tr>
            </thead>
            <tbody>
              {rates.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.code}</strong>
                    <div className={styles.kpiHint}>
                      {r.display_name} · {PACKAGE_LABELS[r.package_name]}
                    </div>
                  </td>
                  <td>
                    <div>{PROJECT_TYPE_META[r.project_type].label}</div>
                    <div className={styles.kpiHint}>{SPACE_TYPE_LABELS[r.space_type]}</div>
                  </td>
                  <td>
                    <strong>{r.municipality || 'Province / Region-wide'}</strong>
                    <div className={styles.kpiHint}>{r.province || 'All areas'}</div>
                  </td>
                  <td className={styles.num}>
                    <strong>
                      {formatPhp(r.rate_cents, { wholeOnly: true })}/{r.unit === 'sqm' ? 'm²' : r.unit}
                    </strong>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{r.effective_from}</td>
                  <td>
                    <span
                      className={`${styles.badge} ${
                        r.status === 'approved'
                          ? styles.badgeGreen
                          : r.status === 'retired'
                            ? styles.badgeMuted
                            : styles.badgeAmber
                      }`}
                    >
                      {r.status === 'inactive_example'
                        ? 'Inactive Example'
                        : r.status === 'approved'
                          ? 'Approved'
                          : 'Retired'}
                    </span>
                  </td>
                  <td>
                    <div className={styles.actions} style={{ gap: '6px' }}>
                      {r.spec_rows.length > 0 && (
                        <button
                          type="button"
                          className={`${styles.btnOutline} ${styles.btnSmall}`}
                          onClick={() =>
                            setExpandedRateId(expandedRateId === r.id ? null : r.id)
                          }
                        >
                          {expandedRateId === r.id ? 'Hide specs' : `Specs (${r.spec_rows.length})`}
                        </button>
                      )}
                      {isAdmin && schemaReady && r.status !== 'approved' && (
                        <button
                          type="button"
                          className={`${styles.btnPrimary} ${styles.btnSmall}`}
                          disabled={isUpdating}
                          onClick={() =>
                            startUpdate(async () => {
                              const res = await updateRateStatusAction(
                                r.id,
                                'approved' as RateVersionStatus,
                              );
                              setStatusFeedback({ ok: res.ok, message: res.message });
                            })
                          }
                        >
                          Publish Approved
                        </button>
                      )}
                      {isAdmin && schemaReady && r.status === 'approved' && (
                        <button
                          type="button"
                          className={`${styles.btnOutline} ${styles.btnSmall}`}
                          disabled={isUpdating}
                          onClick={() =>
                            startUpdate(async () => {
                              const res = await updateRateStatusAction(
                                r.id,
                                'retired' as RateVersionStatus,
                              );
                              setStatusFeedback({ ok: res.ok, message: res.message });
                            })
                          }
                        >
                          Retire
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {expandedRateId && (
          <div className={styles.rowCard}>
            {(() => {
              const target = rates.find((r) => r.id === expandedRateId);
              if (!target) return null;
              return (
                <>
                  <strong>
                    {target.code} — {target.display_name} Specification Sheet
                  </strong>
                  <p className={styles.kpiHint} style={{ margin: 0 }}>
                    {target.notes || target.tax_policy_note}
                  </p>
                  <div className={styles.tableWrap}>
                    <table className={styles.table} style={{ minWidth: '420px' }}>
                      <thead>
                        <tr>
                          <th>Trade</th>
                          <th>Client Specification</th>
                        </tr>
                      </thead>
                      <tbody>
                        {target.spec_rows.map((row) => (
                          <tr key={row.trade}>
                            <td>
                              <strong>{row.trade}</strong>
                            </td>
                            <td>{row.spec}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </section>
    </>
  );
}
