'use client';

import { useActionState, useState } from 'react';
import type { UserRole } from '@/domain/cashflow';
import type { ProcurementDataset } from '@/lib/procurement/dal';
import { saveSupplierAction, type ProcActionResult } from '../actions';
import styles from '@/app/estimates/estimates.module.css';

const initialResult: ProcActionResult = { ok: false, message: '' };

export function SuppliersClient({
  role,
  dataset,
}: {
  role: UserRole;
  dataset: ProcurementDataset;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const [showAdd, setShowAdd] = useState(false);
  const [state, action, pending] = useActionState(saveSupplierAction, initialResult);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Suppliers &amp; Performance</h1>
          <p className={styles.pageSub}>
            Approved supplier contacts, typical lead times, payment terms, and order history.
            Performance denominators show &ldquo;No data&rdquo; when zero completed orders exist.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={() => setShowAdd((v) => !v)}
          >
            {showAdd ? 'Hide Form' : '+ Add / Update Supplier'}
          </button>
        )}
      </div>

      {state.message && (
        <div className={state.ok ? styles.statusOk : styles.statusErr} role="status">
          {state.message}
        </div>
      )}

      {showAdd && canEdit && (
        <form action={action} className={styles.panel} style={{ display: 'grid', gap: '12px' }}>
          <h2>Register Supplier</h2>
          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              Supplier Code
              <input name="supplier_code" required placeholder="e.g. SUP-D" />
            </label>
            <label className={styles.field}>
              Supplier Name
              <input name="name" required placeholder="e.g. Cavite Builders Depot" />
            </label>
            <label className={styles.field}>
              Trade / Categories
              <input name="categories" placeholder="e.g. Floor Tiles, Masonry, Hardware" />
            </label>
            <label className={styles.field}>
              Serviced Areas
              <input name="serviced_areas" defaultValue="Cavite & Laguna" />
            </label>
            <label className={styles.field}>
              Authorized Contact
              <input name="contact_name" placeholder="Name" />
            </label>
            <label className={styles.field}>
              Phone / Email
              <input name="contact_phone" placeholder="+63 9XX ..." />
            </label>
            <label className={styles.field}>
              Typical Lead Time (days)
              <input name="typical_lead_time_days" type="number" min={0} placeholder="3" />
            </label>
            <label className={styles.field}>
              Payment Terms
              <input name="payment_terms" defaultValue="15 days from accepted invoice" />
            </label>
          </div>
          <div className={styles.actions}>
            <button type="submit" className={styles.btnPrimary} disabled={pending}>
              {pending ? 'Saving…' : 'Save Supplier'}
            </button>
          </div>
        </form>
      )}

      <section className={styles.panel}>
        <h2>Supplier Directory ({dataset.suppliers.length})</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Supplier</th>
                <th>Categories &amp; Area</th>
                <th>Lead Time</th>
                <th>Terms</th>
                <th className={styles.num}>Orders</th>
                <th className={styles.num}>Rejected Packs</th>
              </tr>
            </thead>
            <tbody>
              {dataset.suppliers.map((s) => {
                const orders = dataset.orders.filter(
                  (o) => o.supplier_id === s.id || o.supplier_name === s.name,
                );
                const ordIds = new Set(orders.map((o) => o.id));
                const rejected = dataset.orderLines
                  .filter((l) => ordIds.has(l.order_id))
                  .reduce((sum, l) => sum + l.rejected_packs, 0);

                return (
                  <tr key={s.id}>
                    <td>
                      <strong>
                        {s.supplier_code} · {s.name}
                      </strong>
                      <div className={styles.kpiHint}>
                        {[s.contact_name, s.contact_phone].filter(Boolean).join(' · ') || 'No contact'}
                      </div>
                    </td>
                    <td>
                      <div>{s.categories}</div>
                      <div className={styles.kpiHint}>{s.serviced_areas}</div>
                    </td>
                    <td>
                      {s.typical_lead_time_days !== null ? (
                        `${s.typical_lead_time_days} days`
                      ) : (
                        <span className={`${styles.badge} ${styles.badgeAmber}`}>
                          Lead time missing
                        </span>
                      )}
                    </td>
                    <td>{s.payment_terms}</td>
                    <td className={styles.num}>{orders.length || 'No data'}</td>
                    <td className={styles.num}>
                      {orders.length === 0 ? 'No data' : rejected}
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
