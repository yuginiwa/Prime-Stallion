'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useState } from 'react';
import { addDaysIso, formatPhp, type ProjectRow } from '@/domain/cashflow';
import { createOrLinkPmProjectAction, type PmActionResult } from '../actions';
import styles from '@/app/estimates/estimates.module.css';

const initialResult: PmActionResult = { ok: false, message: '' };

export function PmNewProjectClient({
  unlinkedCfProjects,
  todayIso,
}: {
  unlinkedCfProjects: ProjectRow[];
  todayIso: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<'link_cf' | 'create_new'>(
    unlinkedCfProjects.length > 0 ? 'link_cf' : 'create_new',
  );
  const [state, action, pending] = useActionState(createOrLinkPmProjectAction, initialResult);

  useEffect(() => {
    if (state.ok && state.pmProjectId) {
      router.push(`/pm/${state.pmProjectId}/schedule`);
    }
  }, [state.ok, state.pmProjectId, router]);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link href="/pm" className={styles.kpiHint} style={{ textDecoration: 'underline' }}>
            ‹ Back to Project Portfolio
          </Link>
          <h1 style={{ marginTop: '4px' }}>Create or Link Project Workspace</h1>
          <p className={styles.pageSub}>
            Link an existing Cash Flow project (preserving all wallets and transaction history) or
            register a signed construction job with a 100%-weighted work plan.
          </p>
        </div>
      </div>

      {state.message && (
        <div className={state.ok ? styles.statusOk : styles.statusErr} role="status">
          {state.message}
        </div>
      )}

      <section className={styles.panel}>
        <div className={styles.modeTabs} style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <button
            type="button"
            className={`${styles.modeTab} ${mode === 'link_cf' ? styles.modeTabActive : ''}`}
            onClick={() => setMode('link_cf')}
          >
            <strong>Link Existing Cash Flow Project (Recommended)</strong>
            <span style={{ fontSize: '0.76rem' }}>
              Keeps all historical transactions, accounts, and collections intact
            </span>
          </button>
          <button
            type="button"
            className={`${styles.modeTab} ${mode === 'create_new' ? styles.modeTabActive : ''}`}
            onClick={() => setMode('create_new')}
          >
            <strong>Register New Signed Construction Project</strong>
            <span style={{ fontSize: '0.76rem' }}>
              Creates linked finance &amp; operations records with zero cash entries
            </span>
          </button>
        </div>

        <form action={action} className={styles.fieldGrid}>
          <input type="hidden" name="setup_mode" value={mode} />

          {mode === 'link_cf' ? (
            <label className={`${styles.field} ${styles.fieldFull}`}>
              Select Unlinked Cash Flow Project
              <select name="cf_project_id" required defaultValue={unlinkedCfProjects[0]?.id ?? ''}>
                <option value="">Choose an existing project…</option>
                {unlinkedCfProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name} ({formatPhp(p.contract_amount_cents, { wholeOnly: true })})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label className={styles.field}>
                Project Code
                <input name="project_code" required placeholder="e.g. PS-026" />
              </label>
              <label className={styles.field}>
                Project Name
                <input name="project_name" required placeholder="e.g. Silang Residence" />
              </label>
              <label className={styles.field}>
                Client Name
                <input name="client_name" placeholder="Owner / Client name" />
              </label>
              <label className={styles.field}>
                Signed Contract Value (PHP)
                <input name="contract_php" inputMode="decimal" defaultValue="0" />
              </label>
              <label className={styles.field}>
                Approved Internal Cost Budget (PHP)
                <input name="budget_php" inputMode="decimal" defaultValue="0" />
              </label>
            </>
          )}

          <label className={styles.field}>
            Signed Contract Ref (Optional — prevents duplicates)
            <input name="contract_ref" placeholder="e.g. CTR-2026-026" />
          </label>
          <label className={styles.field}>
            Municipality / City
            <input name="municipality" placeholder="e.g. Silang" />
          </label>
          <label className={styles.field}>
            Province
            <input name="province" defaultValue="Cavite" />
          </label>
          <label className={styles.field}>
            Operational Stage
            <select name="operational_stage" defaultValue="active">
              <option value="setup">Setup</option>
              <option value="planned">Planned</option>
              <option value="active">Active</option>
            </select>
          </label>
          <label className={styles.field}>
            Agreed Start Date
            <input name="agreed_start_date" type="date" defaultValue={todayIso} />
          </label>
          <label className={styles.field}>
            Agreed Contractual Finish Date
            <input
              name="agreed_finish_date"
              type="date"
              defaultValue={addDaysIso(todayIso, 180)}
            />
          </label>

          <label
            className={styles.fieldFull}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.86rem' }}
          >
            <input type="checkbox" name="seed_residential_template" value="true" defaultChecked />
            <strong>Seed 100%-weighted Residential Work Plan</strong> (Mobilization 5%, Foundations
            15%, Structure 25%, Masonry 10%, Roofing &amp; Services 15%, Finishes 20%, Turnover 10%)
          </label>

          <div className={`${styles.actions} ${styles.fieldFull}`}>
            <button type="submit" className={styles.btnPrimary} disabled={pending}>
              {pending ? 'Creating workspace…' : 'Open Operations Workspace'}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
