'use client';

import { useActionState, useState } from 'react';
import type { UserRole } from '@/domain/cashflow';
import {
  QUOTATION_PROJECT_TYPES,
  TAX_MODE_LABELS,
  type QuotationProjectType,
  type QuotationTaxMode,
  type QuotationTemplateRow,
} from '@/domain/quotations';
import { createQuotationTemplateAction, type QuotationActionResult } from '../actions';
import styles from '@/app/estimates/estimates.module.css';

const initialResult: QuotationActionResult = { ok: false, message: '' };

export function QuotationSettingsClient({
  role,
  templates,
  schemaReady,
}: {
  role: UserRole;
  templates: QuotationTemplateRow[];
  schemaReady: boolean;
}) {
  const isAdmin = role === 'admin';
  const [showAdd, setShowAdd] = useState(false);
  const [state, createAction, pending] = useActionState(
    createQuotationTemplateAction,
    initialResult,
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Quotation Templates &amp; Commercial Rules</h1>
          <p className={styles.pageSub}>
            Templates supply standard scope sections, exclusions, and milestone triggers. Saving a
            template never authorizes a selling price.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={() => setShowAdd((v) => !v)}
          >
            {showAdd ? 'Close Form' : '+ Add Template'}
          </button>
        )}
      </div>

      {!schemaReady && (
        <div className={styles.statusWarn} role="status">
          Showing built-in templates. Run <code>supabase/migrations/005_quotations_schema.sql</code>{' '}
          in Supabase SQL Editor to customize templates live.
        </div>
      )}

      {state.message && (
        <div className={state.ok ? styles.statusOk : styles.statusErr} role="status">
          {state.message}
        </div>
      )}

      {showAdd && isAdmin && (
        <section className={styles.panel}>
          <h2>Add Reusable Proposal Template</h2>
          <form action={createAction} className={styles.fieldGrid}>
            <label className={styles.field}>
              Template Code
              <input name="code" required placeholder="e.g. TPL-RENOV-01" />
            </label>
            <label className={styles.field}>
              Template Name
              <input name="name" required placeholder="e.g. Residential Renovation & Extension" />
            </label>
            <label className={styles.field}>
              Project Category
              <select name="project_type" defaultValue="residential_new">
                {(Object.keys(QUOTATION_PROJECT_TYPES) as QuotationProjectType[]).map((pt) => (
                  <option key={pt} value={pt}>
                    {QUOTATION_PROJECT_TYPES[pt]}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              Default Tax Policy
              <select name="default_tax_mode" defaultValue="included">
                {(Object.keys(TAX_MODE_LABELS) as QuotationTaxMode[]).map((tm) => (
                  <option key={tm} value={tm}>
                    {TAX_MODE_LABELS[tm]}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              Default Validity (Days)
              <input name="default_validity_days" type="number" min={1} max={180} defaultValue={15} />
            </label>
            <label className={styles.field}>
              Default Items to Confirm
              <input
                name="default_items_to_confirm"
                defaultValue="Confirm site measurements, access, finish schedule, and tax treatment."
              />
            </label>
            <label className={`${styles.field} ${styles.fieldFull}`}>
              Default Separate Costs / Exclusions
              <textarea
                name="default_exclusions"
                rows={2}
                defaultValue="Permits, professional fees, utility connections, appliances, and furniture are outside the selected price."
              />
            </label>
            <div className={`${styles.actions} ${styles.fieldFull}`}>
              <button type="submit" className={styles.btnPrimary} disabled={pending}>
                {pending ? 'Saving…' : 'Save Template'}
              </button>
            </div>
          </form>
        </section>
      )}

      <div style={{ display: 'grid', gap: '16px' }}>
        {templates.map((tpl) => (
          <section key={tpl.id} className={styles.panel}>
            <div className={styles.panelHead}>
              <div>
                <h2>
                  {tpl.code} · {tpl.name}
                </h2>
                <p className={styles.kpiHint}>
                  {QUOTATION_PROJECT_TYPES[tpl.project_type]} · Tax:{' '}
                  {TAX_MODE_LABELS[tpl.default_tax_mode]} · Validity: {tpl.default_validity_days}{' '}
                  days
                </p>
              </div>
              <span className={`${styles.badge} ${styles.badgeGreen}`}>Active Template</span>
            </div>
            <div className={styles.fieldGrid}>
              <div className={styles.rowCard}>
                <span className={styles.kpiLabel}>Default Exclusions</span>
                <p style={{ margin: 0, fontSize: '0.85rem' }}>{tpl.default_exclusions}</p>
              </div>
              <div className={styles.rowCard}>
                <span className={styles.kpiLabel}>Default Milestone Split</span>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.84rem' }}>
                  {tpl.default_milestones.map((m) => (
                    <li key={m.name}>
                      <strong>{m.share_pct}%</strong> — {m.name}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
