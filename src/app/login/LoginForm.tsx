'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import {
  loginAction,
  logoutAction,
  verifyMfaAction,
  type LoginActionState,
} from './actions';
import styles from './login.module.css';

export function LoginForm({
  nextPath,
  supabaseReady,
  initialMfaFactorId,
}: {
  nextPath: string;
  supabaseReady: boolean;
  initialMfaFactorId?: string;
}) {
  const initialState: LoginActionState = initialMfaFactorId
    ? { step: 'mfa', factorId: initialMfaFactorId, next: nextPath }
    : { step: 'password', next: nextPath };

  const [loginState, submitLogin, loginPending] = useActionState(loginAction, initialState);
  const [mfaState, submitMfa, mfaPending] = useActionState(verifyMfaAction, initialState);
  const [showPassword, setShowPassword] = useState(false);

  const isMfaStep = Boolean(initialMfaFactorId || loginState.step === 'mfa');
  const activeFactorId = initialMfaFactorId || loginState.factorId || mfaState.factorId || '';
  const activeNext = loginState.next || mfaState.next || nextPath;
  const activeError = isMfaStep ? mfaState.error : loginState.error;

  return (
    <div className={styles.shell}>
      <section className={styles.card} aria-labelledby="login-heading">
        <div className={styles.brandRow}>
          <span className="horse" style={{ height: '42px' }} aria-hidden="true" />
          <div className={styles.brandText}>
            PRIME STALLION
            <small>FINANCE &amp; CASH FLOW PORTAL</small>
          </div>
        </div>

        <p className={styles.kicker}>Restricted Internal Access</p>
        <h1 id="login-heading" className={styles.title}>
          {isMfaStep ? 'Two-factor verification' : 'Sign in to Cash Flow'}
        </h1>
        <p className={styles.subtitle}>
          {isMfaStep
            ? 'Enter the 6-digit code from your authenticator app to complete sign-in.'
            : 'Authorized Prime Stallion personnel only. Public registration is disabled.'}
        </p>

        {!supabaseReady && (
          <div className={styles.notice} role="status">
            <strong>Setup required:</strong> Configure <code>NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in <code>.env.local</code> (or Vercel
            Environment Variables) and run <code>supabase/migrations/001_cashflow_schema.sql</code>.
          </div>
        )}

        {isMfaStep ? (
          <form className={styles.form} action={submitMfa}>
            <input type="hidden" name="factorId" value={activeFactorId} />
            <input type="hidden" name="next" value={activeNext} />

            {activeError && (
              <div className={styles.error} role="alert">
                {activeError}
              </div>
            )}

            <label className={styles.field} htmlFor="mfa-code">
              6-digit authenticator code
              <input
                id="mfa-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                placeholder="000000"
                className={`${styles.input} ${styles.codeInput}`}
              />
            </label>

            <button type="submit" className={styles.submitBtn} disabled={mfaPending}>
              {mfaPending ? 'Verifying…' : 'Verify & Open Cash Flow'}
            </button>

            <button
              type="button"
              className={styles.backLink}
              style={{ justifySelf: 'start', fontSize: '0.86rem' }}
              onClick={() => logoutAction()}
            >
              Use a different account
            </button>
          </form>
        ) : (
          <form className={styles.form} action={submitLogin}>
            <input type="hidden" name="next" value={activeNext} />

            {activeError && (
              <div className={styles.error} role="alert">
                {activeError}
              </div>
            )}

            <label className={styles.field} htmlFor="login-email">
              Company email
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                required
                maxLength={180}
                placeholder="name@primestallion.ph"
                className={styles.input}
              />
            </label>

            <div className={styles.field}>
              <label htmlFor="login-password">Password</label>
              <div className={styles.passwordWrap}>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  minLength={8}
                  maxLength={160}
                  className={styles.input}
                />
                <button
                  type="button"
                  className={styles.togglePw}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <button type="submit" className={styles.submitBtn} disabled={loginPending}>
              {loginPending ? 'Signing in…' : 'Sign In'}
            </button>
          </form>
        )}

        <div className={styles.footerNote}>
          <span>Invite-only access · Protected by RLS &amp; Audit Log</span>
          <Link href="/" className={styles.backLink}>
            Public site
          </Link>
        </div>
      </section>
    </div>
  );
}
