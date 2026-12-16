import { formatShortDate } from '@/domain/cashflow';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getClientCareDataset } from '@/lib/client-care/dal';
import styles from '@/app/estimates/estimates.module.css';

export const dynamic = 'force-dynamic';

export default async function ClientUpdatesPage() {
  const [, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/client/updates' }),
    getClientCareDataset(),
  ]);

  const released = dataset.releases.filter(
    (r) => r.status === 'released' || r.status === 'superseded',
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Released updates &amp; property documents</h1>
          <p className={styles.pageSub}>
            Every release below is an approved snapshot (C03/C04). Superseded drawings are clearly
            marked so you always reference the latest version.
          </p>
        </div>
      </div>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Document &amp; progress timeline ({released.length})</h2>
        </div>

        {released.length === 0 ? (
          <p className={styles.pageSub}>No approved client releases published yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {released.map((r) => (
              <article
                key={r.id}
                style={{
                  border: '1px solid #d6d4cb',
                  borderRadius: '10px',
                  padding: '14px',
                  background: r.status === 'superseded' ? '#f5f4f0' : '#fff',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <strong>
                      {r.release_ref} · {r.title}
                    </strong>{' '}
                    <span style={{ fontSize: '0.8rem', color: '#5b5a52' }}>
                      v{r.version_no} · {r.project_code} ({r.unit_label})
                    </span>
                  </div>
                  <strong style={{ color: r.status === 'superseded' ? '#b42318' : '#166534', textTransform: 'uppercase', fontSize: '0.75rem' }}>
                    {r.status}
                  </strong>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#6b685d', marginTop: '4px' }}>
                  Cutoff {formatShortDate(r.cutoff_date)}
                  {r.verified_pct !== null ? ` · Verified ${r.verified_pct}%` : ''}
                  {r.planned_pct !== null ? ` vs ${r.planned_pct}% planned` : ''}
                  {r.forecast_finish_date ? ` · Forecast ${formatShortDate(r.forecast_finish_date)}` : ''}
                </div>
                {r.client_summary && <p style={{ margin: '8px 0 4px' }}>{r.client_summary}</p>}
                {r.next_steps && (
                  <p style={{ margin: '4px 0 0', fontSize: '0.86rem', color: '#5b5a52' }}>
                    <strong>Next:</strong> {r.next_steps}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Turnover &amp; warranty documents ({dataset.handoverPacks.length + dataset.components.length})</h2>
        </div>
        {dataset.handoverPacks.length === 0 && dataset.components.length === 0 ? (
          <p className={styles.pageSub}>Turnover packs and signed component warranties will appear here at handover.</p>
        ) : (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {dataset.handoverPacks.map((p) => (
              <a
                key={p.id}
                href={`/api/client-care/forms/turnover?id=${p.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.btnOutline}
              >
                {p.pack_ref} · Turnover Pack PDF
              </a>
            ))}
            {dataset.components.map((c) => (
              <a
                key={c.id}
                href={`/api/client-care/forms/warranty-register?id=${c.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.btnOutline}
              >
                {c.component_code} ({c.source_version}) Warranty PDF
              </a>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
