'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  ACCOUNT_TYPE_LABELS,
  PROJECT_TYPE_LABELS,
  formatPhp,
  parsePhpToCents,
  type AccountBalance,
  type ProjectType,
  type UserRole,
} from '@/domain/cashflow';
import { createProjectWithAccountsAction, type ActionResult } from '../../actions';
import styles from '../../cashflow.module.css';

export function NewProjectWizard({
  role,
  accounts,
  suggestedCode,
  todayIso,
}: {
  role: UserRole;
  accounts: AccountBalance[];
  suggestedCode: string;
  todayIso: string;
}) {
  const router = useRouter();
  const isAdmin = role === 'admin';
  const sharedAccounts = accounts.filter((a) => !a.is_archived && !a.dedicated_project_id);

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1 fields
  const [code, setCode] = useState(suggestedCode);
  const [name, setName] = useState('');
  const [clientName, setClientName] = useState('');
  const [location, setLocation] = useState('');
  const [projectType, setProjectType] = useState<ProjectType>('build');
  const [contractAmount, setContractAmount] = useState('');
  const [budget, setBudget] = useState('');
  const [retentionPct, setRetentionPct] = useState('5');
  const [startDate, setStartDate] = useState(todayIso);
  const [targetEndDate, setTargetEndDate] = useState('');

  // Step 2 fields
  const [linkedIds, setLinkedIds] = useState<string[]>(
    sharedAccounts[0] ? [sharedAccounts[0].id] : [],
  );
  const [defaultCollectionId, setDefaultCollectionId] = useState<string>(
    sharedAccounts[0]?.id ?? '',
  );
  const [defaultExpenseId, setDefaultExpenseId] = useState<string>(
    sharedAccounts[0]?.id ?? '',
  );
  const [createSiteWallet, setCreateSiteWallet] = useState(false);
  const [walletName, setWalletName] = useState('');
  const [walletCustodian, setWalletCustodian] = useState('Site engineer');
  const [fundFromId, setFundFromId] = useState<string>(sharedAccounts[0]?.id ?? '');
  const [proposedTransfer, setProposedTransfer] = useState('');

  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [isPending, startTransition] = useTransition();

  const contractCents = parsePhpToCents(contractAmount || '0', true, false) ?? 0;
  const budgetCents = parsePhpToCents(budget || '0', true, false) ?? 0;
  const transferCents = parsePhpToCents(proposedTransfer || '0', true, false) ?? 0;

  function toggleLinked(id: string) {
    setLinkedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function effectiveWalletName() {
    return walletName.trim() || (name.trim() ? `${name.trim()} site cash` : 'Site cash wallet');
  }

  function submitProject() {
    setFeedback(null);
    const fd = new FormData();
    fd.set('code', code);
    fd.set('name', name);
    fd.set('client_name', clientName);
    fd.set('location', location);
    fd.set('project_type', projectType);
    fd.set('status', 'active');
    fd.set('contract_amount', contractAmount || '0');
    fd.set('budget', budget || '0');
    fd.set('retention_pct', retentionPct || '0');
    fd.set('start_date', startDate);
    fd.set('target_end_date', targetEndDate);

    for (const id of linkedIds) {
      fd.append('linked_account_ids', id);
    }
    fd.set('default_collection_account_id', defaultCollectionId);
    fd.set(
      'default_expense_account_id',
      createSiteWallet && isAdmin ? '__NEW_WALLET__' : defaultExpenseId,
    );
    if (createSiteWallet) {
      fd.set('create_site_wallet', 'true');
      fd.set('wallet_name', effectiveWalletName());
      fd.set('wallet_custodian', walletCustodian);
      fd.set('fund_from_account_id', fundFromId);
      fd.set('proposed_transfer_amount', proposedTransfer || '0');
    }

    startTransition(async () => {
      const res = await createProjectWithAccountsAction({ ok: false, message: '' }, fd);
      setFeedback(res);
      if (res.ok && res.projectId) {
        router.push(`/cashflow/projects/${res.projectId}`);
      }
    });
  }

  const defaultExpenseLabel =
    createSiteWallet && isAdmin
      ? effectiveWalletName()
      : sharedAccounts.find((a) => a.id === defaultExpenseId)?.name ?? 'Not selected';

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>New project</h1>
          <p className={styles.pageSub}>
            Step {step} of 3 /{' '}
            {step === 1
              ? 'Enter project contract and budget details'
              : step === 2
                ? 'Choose the accounts this project can use'
                : 'Review project details and linked accounts'}
          </p>
        </div>
        <Link href="/cashflow/projects" className={styles.btnOutline}>
          Back to Projects
        </Link>
      </div>

      <div className={styles.stepper} aria-label="Project setup progress">
        <div className={`${styles.stepItem} ${step >= 1 ? styles.stepItemActive : ''}`}>
          <span className={`${styles.stepCircle} ${step >= 1 ? styles.stepCircleActive : ''}`}>1</span>
          Project details
        </div>
        <span className={styles.stepLine} aria-hidden="true" />
        <div className={`${styles.stepItem} ${step >= 2 ? styles.stepItemActive : ''}`}>
          <span className={`${styles.stepCircle} ${step >= 2 ? styles.stepCircleActive : ''}`}>2</span>
          Accounts &amp; wallets
        </div>
        <span className={styles.stepLine} aria-hidden="true" />
        <div className={`${styles.stepItem} ${step >= 3 ? styles.stepItemActive : ''}`}>
          <span className={`${styles.stepCircle} ${step >= 3 ? styles.stepCircleActive : ''}`}>3</span>
          Review
        </div>
      </div>

      {feedback && (
        <div className={feedback.ok ? styles.statusOk : styles.statusErr} role="status">
          {feedback.message}
        </div>
      )}

      <div className={styles.twoCol}>
        <section className={styles.panel}>
          {step === 1 ? (
            <>
              <h2>Project details</h2>
              <div className={styles.fieldGrid}>
                <label className={styles.field}>
                  Project code
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    required
                    maxLength={32}
                    placeholder="PS-026"
                  />
                </label>
                <label className={styles.field}>
                  Project name
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    maxLength={160}
                    placeholder="e.g. Silang House"
                  />
                </label>
                <label className={styles.field}>
                  Client name
                  <input
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    maxLength={160}
                    placeholder="Homeowner or company"
                  />
                </label>
                <label className={styles.field}>
                  Site location
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    maxLength={160}
                    placeholder="e.g. Silang, Cavite"
                  />
                </label>
                <label className={styles.field}>
                  Project type
                  <select
                    value={projectType}
                    onChange={(e) => setProjectType(e.target.value as ProjectType)}
                  >
                    {Object.entries(PROJECT_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  Retention rate (%)
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.5"
                    value={retentionPct}
                    onChange={(e) => setRetentionPct(e.target.value)}
                  />
                </label>
                <label className={styles.field}>
                  Approved contract value (PHP)
                  <input
                    inputMode="decimal"
                    value={contractAmount}
                    onChange={(e) => setContractAmount(e.target.value)}
                    placeholder="e.g. 2,000,000"
                  />
                </label>
                <label className={styles.field}>
                  Approved cost budget (PHP)
                  <input
                    inputMode="decimal"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="e.g. 1,600,000"
                  />
                </label>
                <label className={styles.field}>
                  Start date
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </label>
                <label className={styles.field}>
                  Target completion (Optional)
                  <input
                    type="date"
                    value={targetEndDate}
                    onChange={(e) => setTargetEndDate(e.target.value)}
                  />
                </label>
              </div>
              <div className={styles.filters}>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={name.trim().length < 2 || code.trim().length < 2}
                  onClick={() => {
                    if (!walletName && name.trim()) setWalletName(`${name.trim()} site cash`);
                    setStep(2);
                  }}
                >
                  Continue to Accounts &amp; Wallets ›
                </button>
              </div>
            </>
          ) : step === 2 ? (
            <>
              <div>
                <h2>Where will payments come from?</h2>
                <p className={styles.kpiHint} style={{ marginTop: '4px' }}>
                  Link an existing shared account or set up a separate wallet for cash kept on site.
                </p>
              </div>

              {sharedAccounts.length === 0 ? (
                <p className={styles.kpiHint}>
                  No shared company accounts exist yet. You can add them in{' '}
                  <Link href="/cashflow/accounts" className="under">
                    Accounts
                  </Link>{' '}
                  anytime.
                </p>
              ) : (
                <div style={{ display: 'grid', gap: '10px' }}>
                  {sharedAccounts.map((acc) => {
                    const checked = linkedIds.includes(acc.id);
                    return (
                      <label
                        key={acc.id}
                        className={`${styles.accountOption} ${
                          checked ? styles.accountOptionSelected : ''
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleLinked(acc.id)}
                        />
                        <div>
                          <strong style={{ display: 'block' }}>{acc.name}</strong>
                          <span className={styles.kpiHint}>
                            {ACCOUNT_TYPE_LABELS[acc.account_type]} · Shared company account
                            {defaultCollectionId === acc.id ? ' · Default for client collections' : ''}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              {linkedIds.length > 0 && (
                <div className={styles.fieldGrid}>
                  <label className={styles.field}>
                    Default for client collections
                    <select
                      value={defaultCollectionId}
                      onChange={(e) => setDefaultCollectionId(e.target.value)}
                    >
                      <option value="">None</option>
                      {sharedAccounts
                        .filter((a) => linkedIds.includes(a.id))
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className={styles.field}>
                    Default for site expenses
                    <select
                      value={createSiteWallet && isAdmin ? '__NEW_WALLET__' : defaultExpenseId}
                      onChange={(e) => setDefaultExpenseId(e.target.value)}
                      disabled={createSiteWallet && isAdmin}
                    >
                      {createSiteWallet && isAdmin && (
                        <option value="__NEW_WALLET__">{effectiveWalletName()}</option>
                      )}
                      <option value="">None</option>
                      {sharedAccounts
                        .filter((a) => linkedIds.includes(a.id))
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
              )}

              <div
                style={{
                  borderTop: '1px solid #e6e4dc',
                  paddingTop: '16px',
                  display: 'grid',
                  gap: '14px',
                }}
              >
                <label
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <span>
                    {isAdmin ? 'Create a dedicated site wallet' : 'Request a dedicated site wallet'}
                  </span>
                  <input
                    type="checkbox"
                    checked={createSiteWallet}
                    onChange={(e) => setCreateSiteWallet(e.target.checked)}
                    style={{ width: '20px', height: '20px', accentColor: '#146c43' }}
                  />
                </label>

                {createSiteWallet && (
                  <>
                    <div className={styles.fieldGrid}>
                      <label className={styles.field}>
                        Wallet name
                        <input
                          value={walletName}
                          onChange={(e) => setWalletName(e.target.value)}
                          maxLength={120}
                          placeholder={`${name || 'Project'} site cash`}
                        />
                      </label>
                      <label className={styles.field}>
                        Custodian
                        <input
                          value={walletCustodian}
                          onChange={(e) => setWalletCustodian(e.target.value)}
                          maxLength={120}
                          placeholder="e.g. Site engineer"
                        />
                      </label>
                      <label className={styles.field}>
                        Fund from (Optional handover transfer)
                        <select
                          value={fundFromId}
                          onChange={(e) => setFundFromId(e.target.value)}
                        >
                          <option value="">None yet</option>
                          {sharedAccounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={styles.field}>
                        Transfer after setup (PHP)
                        <input
                          inputMode="decimal"
                          value={proposedTransfer}
                          onChange={(e) => setProposedTransfer(e.target.value)}
                          placeholder="e.g. 25,000"
                        />
                      </label>
                    </div>
                    <p style={{ fontSize: '0.84rem', color: '#146c43', fontWeight: 600 }}>
                      Starting balance is ₱0.00. The wallet stays at zero until the actual cash handover
                      transfer is confirmed.
                    </p>
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <h2>Review &amp; create project</h2>
              <div className={styles.breakdownList}>
                <div className={styles.breakdownRow}>
                  <span className={styles.kpiHint}>Code &amp; Name</span>
                  <strong>
                    {code.toUpperCase()} · {name}
                  </strong>
                </div>
                <div className={styles.breakdownRow}>
                  <span className={styles.kpiHint}>Client &amp; Location</span>
                  <strong>
                    {[clientName, location].filter(Boolean).join(' · ') || 'Not set'}
                  </strong>
                </div>
                <div className={styles.breakdownRow}>
                  <span className={styles.kpiHint}>Approved Contract</span>
                  <strong>{contractCents > 0 ? formatPhp(contractCents) : 'Not set'}</strong>
                </div>
                <div className={styles.breakdownRow}>
                  <span className={styles.kpiHint}>Approved Cost Budget</span>
                  <strong>{budgetCents > 0 ? formatPhp(budgetCents) : 'Not set'}</strong>
                </div>
                <div className={styles.breakdownRow}>
                  <span className={styles.kpiHint}>Retention Rate</span>
                  <strong>{retentionPct || '0'}%</strong>
                </div>
                <div className={styles.breakdownRow}>
                  <span className={styles.kpiHint}>Linked Accounts</span>
                  <strong>
                    {sharedAccounts
                      .filter((a) => linkedIds.includes(a.id))
                      .map((a) => a.name)
                      .join(', ') || 'None'}
                  </strong>
                </div>
                {createSiteWallet && (
                  <div className={styles.breakdownRow}>
                    <span className={styles.kpiHint}>
                      {isAdmin ? 'Dedicated Site Wallet' : 'Pending Wallet Request'}
                    </span>
                    <strong>
                      {effectiveWalletName()} ({walletCustodian || 'No custodian'})
                      {transferCents > 0 ? ` · Scheduled transfer ${formatPhp(transferCents)}` : ''}
                    </strong>
                  </div>
                )}
              </div>

              <div className={styles.filters}>
                <button
                  type="button"
                  className={styles.btnOutline}
                  onClick={() => setStep(2)}
                >
                  Back
                </button>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={isPending}
                  onClick={submitProject}
                >
                  {isPending ? 'Creating project…' : 'Create project & open workspace'}
                </button>
              </div>
            </>
          )}
        </section>

        {/* Right Summary Sidebar (Mockup Page 3) */}
        <aside className={styles.panel} aria-label="Project setup summary">
          <div>
            <h2>{name.trim() || 'New project'}</h2>
            <p className={styles.kpiHint} style={{ marginTop: '4px' }}>
              {code.toUpperCase()} / {PROJECT_TYPE_LABELS[projectType]}
              {location ? ` / ${location}` : ''}
            </p>
          </div>

          <div className={styles.breakdownList}>
            <div className={styles.breakdownRow}>
              <span className={styles.kpiHint}>Contract value</span>
              <strong>{contractCents > 0 ? formatPhp(contractCents, { wholeOnly: true }) : 'Not set'}</strong>
            </div>
            <div className={styles.breakdownRow}>
              <span className={styles.kpiHint}>Cost budget</span>
              <strong>{budgetCents > 0 ? formatPhp(budgetCents, { wholeOnly: true }) : 'Not set'}</strong>
            </div>
            <div className={styles.breakdownRow}>
              <span className={styles.kpiHint}>Retention rate</span>
              <strong>{retentionPct || '0'}%</strong>
            </div>
            <div className={styles.breakdownRow}>
              <span className={styles.kpiHint}>Default expense account</span>
              <strong>{defaultExpenseLabel}</strong>
            </div>
          </div>

          <div className={styles.calloutGold}>
            <strong>Who can add a wallet?</strong>
            <span>
              An admin can create a dedicated site wallet during setup at ₱0.00. An encoder can
              request one for admin approval and keep working with an existing, authorized account.
            </span>
          </div>

          {step === 2 && (
            <div className={styles.filters}>
              <button type="button" className={styles.btnOutline} onClick={() => setStep(1)}>
                Back
              </button>
              <button
                type="button"
                className={styles.btnPrimary}
                style={{ flex: 1 }}
                onClick={() => setStep(3)}
              >
                Review project ›
              </button>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
