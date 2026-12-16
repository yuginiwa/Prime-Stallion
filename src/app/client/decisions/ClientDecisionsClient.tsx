'use client';

import { useActionState } from 'react';
import { formatPhp, formatShortDate } from '@/domain/cashflow';
import {
  submitDecisionResponseAction,
  type ClientCareActionState,
} from '@/lib/client-care/actions';
import type { ClientCareDataset } from '@/lib/client-care/dal';
import styles from '@/app/estimates/estimates.module.css';

const INIT_STATE: ClientCareActionState = { ok: false };

export function ClientDecisionsClient({ dataset }: { dataset: ClientCareDataset }) {
  const [state, action, pending] = useActionState(submitDecisionResponseAction, INIT_STATE);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Your decisions &amp; selections</h1>
          <p className={styles.pageSub}>
            Every response is locked to the active revision (C05). Multi-owner decisions wait for
            all required signers to agree on the same version (C06). A portal response never
            bypasses signed change-order agreements.
          </p>
        </div>
      </div>

      {state.error && <div className={styles.statusErr}>{state.error}</div>}
      {state.ok && <div className={styles.statusOk}>{state.message}</div>}

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Decision items ({dataset.decisions.length})</h2>
        </div>

        {dataset.decisions.length === 0 ? (
          <p className={styles.pageSub}>No pending selections or optional additions at this time.</p>
        ) : (
          <div style={{ display: 'grid', gap: '16px' }}>
            {dataset.decisions.map((dec) => {
              const responses = dataset.decisionResponses.filter(
                (r) => r.decision_id === dec.id && r.version_no === dec.version_no,
              );
              return (
                <article
                  key={dec.id}
                  style={{
                    border: '1px solid #d6d4cb',
                    borderRadius: '10px',
                    padding: '16px',
                    background: '#faf9f5',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div>
                      <strong>
                        {dec.decision_ref} · {dec.title}
                      </strong>{' '}
                      <span style={{ fontSize: '0.8rem', color: '#5b5a52' }}>
                        Rev {dec.version_no} · {dec.affected_area || dec.project_code}
                      </span>
                    </div>
                    <strong style={{ textTransform: 'uppercase', fontSize: '0.78rem' }}>
                      {dec.status.replace('_', ' ')} ({responses.length}/{dec.required_quorum} quorum)
                    </strong>
                  </div>

                  <p style={{ margin: '8px 0' }}>{dec.question_text}</p>
                  <div style={{ fontSize: '0.82rem', color: '#5b5a52', marginBottom: '12px' }}>
                    <strong>Price effect:</strong>{' '}
                    {dec.price_impact_cents !== null ? formatPhp(dec.price_impact_cents) : 'Under assessment'}{' '}
                    · <strong>Schedule effect:</strong> {dec.schedule_impact_text}
                    {dec.due_date ? ` · Due ${formatShortDate(dec.due_date)}` : ''}
                  </div>

                  {dec.status === 'conflict_review' && (
                    <div className={styles.statusWarn}>
                      Co-owner disagreement recorded (C06) — routed to your project coordinator
                      before any purchase or billing.
                    </div>
                  )}

                  {responses.length > 0 && (
                    <ul style={{ margin: '0 0 12px', paddingLeft: '18px', fontSize: '0.82rem' }}>
                      {responses.map((r) => (
                        <li key={r.id}>
                          <strong>{r.responder_name}:</strong> {r.response_action}{' '}
                          {r.selected_option ? `— ${r.selected_option}` : ''}{' '}
                          {r.comment_text ? `("${r.comment_text}")` : ''}
                        </li>
                      ))}
                    </ul>
                  )}

                  {dec.status === 'open' && (
                    <form action={action} className={styles.formGrid}>
                      <input type="hidden" name="decision_id" value={dec.id} />
                      <input type="hidden" name="expected_version" value={String(dec.version_no)} />
                      <label className={styles.field}>
                        <span className={styles.label}>Option</span>
                        <select name="selected_option" className={styles.select}>
                          {(dec.options_json.length > 0 ? dec.options_json : ['Approve option']).map(
                            (opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                      <label className={styles.field}>
                        <span className={styles.label}>Comment or question</span>
                        <input
                          name="comment_text"
                          className={styles.input}
                          placeholder="Optional clarification"
                        />
                      </label>
                      <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="submit"
                          name="response_action"
                          value="choose"
                          className={styles.btnPrimary}
                          disabled={pending}
                        >
                          Choose Option
                        </button>
                        <button
                          type="submit"
                          name="response_action"
                          value="ask_question"
                          className={styles.btnOutline}
                          disabled={pending}
                        >
                          Ask Question
                        </button>
                        <button
                          type="submit"
                          name="response_action"
                          value="decline"
                          className={styles.btnOutline}
                          disabled={pending}
                        >
                          Decline
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
