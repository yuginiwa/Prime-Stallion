'use client';

import { useActionState, useState } from 'react';
import { formatShortDate, type UserRole } from '@/domain/cashflow';
import { TOOL_STATUS_LABELS, isToolOverdue } from '@/domain/inventory';
import type { InventoryDataset } from '@/lib/inventory/dal';
import {
  checkoutToolAction,
  clearToolInspectionAction,
  createToolAction,
  returnToolAction,
  type InvActionState,
} from '../actions';
import styles from '@/app/estimates/estimates.module.css';
import inv from '../inventory.module.css';

const INIT_STATE: InvActionState = { ok: false };

export function ToolsClient({
  role,
  dataset,
  todayIso,
}: {
  role: UserRole;
  dataset: InventoryDataset;
  todayIso: string;
}) {
  const canEdit = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';

  const [selectedId, setSelectedId] = useState(dataset.tools[0]?.id ?? '');
  const [scanTag, setScanTag] = useState('');
  const [showScanBar, setShowScanBar] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [showAddTool, setShowAddTool] = useState(false);
  const [returnCond, setReturnCond] = useState<'under_inspection' | 'available' | 'out_of_service'>(
    'under_inspection',
  );

  const [coState, coAction, coPending] = useActionState(checkoutToolAction, INIT_STATE);
  const [retState, retAction, retPending] = useActionState(returnToolAction, INIT_STATE);
  const [clrState, clrAction, clrPending] = useActionState(clearToolInspectionAction, INIT_STATE);
  const [addState, addAction, addPending] = useActionState(createToolAction, INIT_STATE);

  const activeTool =
    dataset.tools.find((t) => t.id === selectedId) ?? dataset.tools[0] ?? null;

  const activeEvents = activeTool
    ? dataset.toolEvents.filter((e) => e.tool_id === activeTool.id)
    : [];

  const availableTools = dataset.tools.filter((t) => t.status === 'available');
  const activeOverdue = activeTool ? isToolOverdue(activeTool, todayIso) : false;

  const handleScanLookup = () => {
    const q = scanTag.trim().toLowerCase();
    if (!q) return;
    const match = dataset.tools.find(
      (t) =>
        t.asset_tag.toLowerCase() === q ||
        t.serial_number.toLowerCase() === q ||
        t.name.toLowerCase().includes(q),
    );
    if (match) setSelectedId(match.id);
  };

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Tool custody</h1>
          <p className={styles.pageSub}>
            {formatShortDate(todayIso)} · Registered tools &amp; equipment ({dataset.tools.length})
          </p>
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.btnOutline}
            onClick={() => setShowScanBar((v) => !v)}
          >
            Scan asset tag
          </button>
          {canEdit && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => setShowCheckout((v) => !v)}
            >
              Check out tool ›
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              className={styles.btnOutline}
              onClick={() => setShowAddTool((v) => !v)}
            >
              + Register asset
            </button>
          )}
        </div>
      </div>

      {coState.error && <div className={styles.statusErr}>{coState.error}</div>}
      {coState.ok && <div className={styles.statusOk}>{coState.message}</div>}
      {retState.error && <div className={styles.statusErr}>{retState.error}</div>}
      {retState.ok && <div className={styles.statusOk}>{retState.message}</div>}
      {clrState.error && <div className={styles.statusErr}>{clrState.error}</div>}
      {clrState.ok && <div className={styles.statusOk}>{clrState.message}</div>}
      {addState.error && <div className={styles.statusErr}>{addState.error}</div>}
      {addState.ok && <div className={styles.statusOk}>{addState.message}</div>}

      {/* QR / Asset Tag Lookup (authenticated only — QR grants no public access per I19) */}
      {showScanBar && (
        <div className={styles.filterBar} style={{ marginBottom: '16px' }}>
          <input
            className={styles.input}
            placeholder="Scan or enter asset tag (e.g. TL-0042) or serial number…"
            value={scanTag}
            onChange={(e) => setScanTag(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleScanLookup();
              }
            }}
            style={{ minWidth: '280px', flex: 1 }}
          />
          <button type="button" className={styles.btnPrimary} onClick={handleScanLookup}>
            Locate asset
          </button>
        </div>
      )}

      {/* Checkout Drawer (I17 / I18) */}
      {showCheckout && canEdit && (
        <section className={styles.panel} style={{ marginBottom: '18px' }}>
          <div className={styles.panelHead}>
            <h2>Check out available tool</h2>
          </div>
          <p className={styles.pageSub} style={{ marginBottom: '12px' }}>
            Only <strong>Available</strong> assets can be checked out. Tools currently on loan or
            held for inspection are locked against second checkout (I17 &amp; I18).
          </p>
          <form
            action={async (fd) => {
              await coAction(fd);
              setShowCheckout(false);
            }}
            className={styles.formGrid}
          >
            <label className={styles.field}>
              <span className={styles.label}>Tool asset</span>
              <select name="tool_id" className={styles.select} required>
                {availableTools.length === 0 ? (
                  <option value="">No tools currently available</option>
                ) : (
                  availableTools.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.asset_tag} · {t.name} ({t.model || 'Standard'})
                    </option>
                  ))
                )}
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Named custodian</span>
              <input name="custodian" className={styles.input} placeholder="e.g. Site engineer" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Project code</span>
              <input name="project_code" className={styles.input} placeholder="e.g. PS-001" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Work area</span>
              <input name="work_area" className={styles.input} placeholder="Ground floor · FIN-01" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Due back date</span>
              <input type="date" name="due_back_at" className={styles.input} defaultValue={todayIso} required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Condition &amp; photo ref</span>
              <input name="condition_note" className={styles.input} defaultValue="Good working order" />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button
                type="submit"
                className={styles.btnPrimary}
                disabled={coPending || availableTools.length === 0}
              >
                {coPending ? 'Checking out…' : 'Confirm Tool Checkout'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Register New Tool Drawer */}
      {showAddTool && canEdit && (
        <section className={styles.panel} style={{ marginBottom: '18px' }}>
          <div className={styles.panelHead}>
            <h2>Register reusable tool or rented equipment</h2>
          </div>
          <form
            action={async (fd) => {
              await addAction(fd);
              setShowAddTool(false);
            }}
            className={styles.formGrid}
          >
            <label className={styles.field}>
              <span className={styles.label}>Asset tag</span>
              <input name="asset_tag" className={styles.input} placeholder="TL-0058" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Tool name</span>
              <input name="name" className={styles.input} placeholder="Rotary hammer drill" required />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Model</span>
              <input name="model" className={styles.input} placeholder="Bosch GBH 2-26" />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Serial number</span>
              <input name="serial_number" className={styles.input} />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Ownership</span>
              <select name="ownership_type" className={styles.select} defaultValue="company">
                <option value="company">Company-owned asset</option>
                <option value="rented">Rented equipment</option>
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Home location</span>
              <select name="home_location_id" className={styles.select}>
                {dataset.locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className={styles.btnPrimary} disabled={addPending}>
                {addPending ? 'Saving…' : 'Register Asset'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* CONCEPT 04: Split Pane — Tool Register + Asset History (Left) & Record Return (Right) */}
      <div className={inv.splitPane}>
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Tool register</h2>
            {activeTool && (
              <a
                href={`/api/inventory/forms/tool-checkout?id=${activeTool.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
              >
                Print Form 04
              </a>
            )}
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Holder</th>
                  <th>Due date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {dataset.tools.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: '24px', color: '#6b685d' }}>
                      No tools registered yet. Click &ldquo;+ Register asset&rdquo; above to add
                      your first tool or rented equipment.
                    </td>
                  </tr>
                ) : (
                  dataset.tools.map((tool) => {
                    const overdue = isToolOverdue(tool, todayIso);
                    const statusText = overdue ? 'Overdue' : TOOL_STATUS_LABELS[tool.status];
                    const statusColor = overdue
                      ? '#b42318'
                      : tool.status === 'available'
                        ? '#146c43'
                        : tool.status === 'under_inspection' || tool.status === 'out_of_service'
                          ? '#9a6700'
                          : '#1c4e80';
                    return (
                      <tr
                        key={tool.id}
                        style={{
                          background: activeTool?.id === tool.id ? '#faf6ea' : undefined,
                          cursor: 'pointer',
                        }}
                        onClick={() => setSelectedId(tool.id)}
                      >
                        <td>
                          <strong>
                            {tool.asset_tag} · {tool.name}
                          </strong>
                          {tool.ownership_type === 'rented' && (
                            <span style={{ fontSize: '0.74rem', marginLeft: '6px', color: '#8a5612' }}>
                              (Rented)
                            </span>
                          )}
                        </td>
                        <td>{tool.current_holder}</td>
                        <td>{tool.due_back_at ? formatShortDate(tool.due_back_at) : '—'}</td>
                        <td style={{ fontWeight: 800, color: statusColor }}>{statusText}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Asset History inset box */}
          {activeTool && (
            <div className={inv.historyBox}>
              <h4>Asset history / {activeTool.asset_tag}</h4>
              {activeEvents.length === 0 ? (
                <div className={inv.historyRow}>
                  <span className={inv.historyDate}>Current</span>
                  <span>
                    {activeTool.condition_note || 'Registered at home location'} · Holder:{' '}
                    {activeTool.current_holder}
                  </span>
                </div>
              ) : (
                activeEvents.slice(0, 6).map((ev) => (
                  <div key={ev.id} className={inv.historyRow}>
                    <span className={inv.historyDate}>{formatShortDate(ev.event_date)}</span>
                    <span>{ev.condition_note || `${ev.event_type} → ${ev.to_holder}`}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </section>

        {/* RIGHT PANE: Record Return / Inspection Release (Concept 04) */}
        <section className={styles.panel}>
          {activeTool ? (
            <>
              <div className={styles.panelHead}>
                <h2>
                  {activeTool.status === 'under_inspection'
                    ? 'Inspection hold review'
                    : 'Record return'}
                </h2>
                {activeOverdue && <span className={inv.overduePill}>Overdue</span>}
                {activeTool.status === 'under_inspection' && (
                  <span className={inv.syncBadge}>On hold</span>
                )}
              </div>

              <div style={{ marginBottom: '14px' }}>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#111210' }}>
                  {activeTool.asset_tag} / {activeTool.name}
                </div>
                <div style={{ fontSize: '0.84rem', color: '#5b5a52' }}>
                  Last holder · {activeTool.current_holder}
                  {activeTool.serial_number ? ` · SN ${activeTool.serial_number}` : ''}
                </div>
              </div>

              {activeTool.status === 'under_inspection' ? (
                <form action={clrAction} style={{ display: 'grid', gap: '12px' }}>
                  <input type="hidden" name="tool_id" value={activeTool.id} />
                  <div className={inv.phoneInfoWarn}>
                    <strong>Unavailable for checkout (I18)</strong>
                    <span>
                      {activeTool.condition_note ||
                        'The tool stays unavailable until the designated reviewer clears it for use.'}
                    </span>
                  </div>
                  <label className={styles.field}>
                    <span className={styles.label}>Reviewer decision &amp; inspection notes</span>
                    <input
                      name="clearance_note"
                      className={styles.input}
                      placeholder="Calibration & safety check passed; cleared for use"
                      required
                    />
                  </label>
                  <button
                    type="submit"
                    className={inv.goldCta}
                    disabled={!isAdmin || clrPending}
                  >
                    {clrPending
                      ? 'Clearing…'
                      : isAdmin
                        ? 'Clear inspection hold → Available'
                        : 'Admin reviewer required to clear'}
                  </button>
                </form>
              ) : (
                <form action={retAction} style={{ display: 'grid', gap: '12px' }}>
                  <input type="hidden" name="tool_id" value={activeTool.id} />
                  <label className={styles.field}>
                    <span className={styles.label}>Return location</span>
                    <select
                      name="return_location_id"
                      className={styles.select}
                      defaultValue={activeTool.home_location_id ?? dataset.locations[0]?.id ?? ''}
                    >
                      {dataset.locations.map((l) => (
                        <option key={l.id} value={l.id}>{l.name}</option>
                      ))}
                    </select>
                  </label>

                  <label className={styles.field}>
                    <span className={styles.label}>Condition on arrival</span>
                    <select
                      name="condition_on_arrival"
                      className={styles.select}
                      value={returnCond}
                      onChange={(e) =>
                        setReturnCond(
                          e.target.value as 'under_inspection' | 'available' | 'out_of_service',
                        )
                      }
                    >
                      <option value="under_inspection">Needs inspection</option>
                      <option value="available">Good condition · Available immediately</option>
                      <option value="out_of_service">Damaged · Out of service</option>
                    </select>
                  </label>

                  <label className={styles.field}>
                    <span className={styles.label}>+ Condition note or photo reference</span>
                    <input
                      name="condition_note"
                      className={styles.input}
                      placeholder="Describe damage, missing accessories, or photo reference"
                    />
                  </label>

                  {returnCond !== 'available' && (
                    <div className={inv.phoneInfoWarn}>
                      <strong>Hold for review</strong>
                      <span>
                        The tool stays unavailable until the designated reviewer clears it for use.
                      </span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className={inv.goldCta}
                    disabled={!canEdit || retPending || activeTool.status === 'available'}
                  >
                    {retPending
                      ? 'Recording…'
                      : returnCond === 'under_inspection'
                        ? 'Return to inspection hold'
                        : returnCond === 'out_of_service'
                          ? 'Mark out of service'
                          : 'Return as Available'}
                  </button>
                </form>
              )}
            </>
          ) : (
            <p className={styles.pageSub}>Select a tool from the register to manage returns.</p>
          )}
        </section>
      </div>

      <p style={{ fontSize: '0.82rem', color: '#6b685d', margin: '4px 0 0' }}>
        <strong>Tool rule:</strong> A tool has one current custodian. Returning it for inspection
        prevents a second checkout until an Admin reviewer clears the hold.
      </p>
    </>
  );
}
