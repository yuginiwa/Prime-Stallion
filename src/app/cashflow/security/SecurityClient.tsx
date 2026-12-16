'use client';

import { useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import styles from '../cashflow.module.css';

type FactorSummary = {
  id: string;
  friendlyName: string;
  status: string;
  createdAt: string;
};

export function SecurityClient({
  email,
  initialFactors,
}: {
  email: string;
  initialFactors: FactorSummary[];
}) {
  const [factors, setFactors] = useState<FactorSummary[]>(initialFactors);
  const [enrolling, setEnrolling] = useState<{
    factorId: string;
    qrCode: string;
    secret: string;
  } | null>(null);
  const [code, setCode] = useState('');
  const [mfaMsg, setMfaMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function startEnroll() {
    setMfaMsg(null);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Prime Stallion Authenticator',
    });
    setBusy(false);
    if (error || !data) {
      setMfaMsg({ ok: false, text: error?.message ?? 'Could not start 2FA enrollment.' });
      return;
    }
    setEnrolling({
      factorId: data.id,
      qrCode: data.totp.qr_code,
      secret: data.totp.secret,
    });
  }

  async function verifyEnroll(e: React.FormEvent) {
    e.preventDefault();
    if (!enrolling) return;
    setMfaMsg(null);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: enrolling.factorId,
      code: code.trim(),
    });
    setBusy(false);
    if (error) {
      setMfaMsg({ ok: false, text: 'Code did not match. Enter the current 6-digit code.' });
      return;
    }
    setFactors((prev) => [
      ...prev,
      {
        id: enrolling.factorId,
        friendlyName: 'Prime Stallion Authenticator',
        status: 'verified',
        createdAt: new Date().toISOString(),
      },
    ]);
    setEnrolling(null);
    setCode('');
    setMfaMsg({ ok: true, text: 'Two-factor authentication is now enabled on your account.' });
  }

  async function removeFactor(factorId: string) {
    setMfaMsg(null);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    setBusy(false);
    if (error) {
      setMfaMsg({ ok: false, text: error.message });
      return;
    }
    setFactors((prev) => prev.filter((f) => f.id !== factorId));
    setMfaMsg({ ok: true, text: 'Authenticator factor removed.' });
  }

  async function updatePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    if (newPassword.length < 12) {
      setPwMsg({ ok: false, text: 'Use at least 12 characters for a strong password.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ ok: false, text: 'Passwords do not match.' });
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setBusy(false);
    if (error) {
      setPwMsg({ ok: false, text: error.message });
      return;
    }
    setNewPassword('');
    setConfirmPassword('');
    setPwMsg({ ok: true, text: 'Password updated successfully.' });
  }

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Account Security &amp; 2FA</h1>
          <p className={styles.pageSub}>
            Signed in as <strong>{email}</strong>. Enable Authenticator App 2FA to protect company financial records.
          </p>
        </div>
      </div>

      <div className={styles.twoCol}>
        <section className={styles.panel} aria-labelledby="mfa-heading">
          <h2 id="mfa-heading">Two-Factor Authentication (TOTP)</h2>
          <p className={styles.kpiHint}>
            Use Google Authenticator, Authy, 1Password, or Microsoft Authenticator. Once enabled, every new login requires a rotating 6-digit code.
          </p>

          {mfaMsg && (
            <div className={mfaMsg.ok ? styles.statusOk : styles.statusErr} role="status">
              {mfaMsg.text}
            </div>
          )}

          {factors.length > 0 && (
            <ul className={styles.alertList}>
              {factors.map((f) => (
                <li key={f.id} className={styles.alertItem}>
                  <div>
                    <strong>{f.friendlyName}</strong>
                    <div className={styles.kpiHint}>Status: {f.status}</div>
                  </div>
                  <button
                    type="button"
                    className={`${styles.btnDanger} ${styles.btnSmall}`}
                    disabled={busy}
                    onClick={() => removeFactor(f.id)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          {enrolling ? (
            <form onSubmit={verifyEnroll} style={{ display: 'grid', gap: '14px' }}>
              <p style={{ fontSize: '0.9rem' }}>
                1. Scan this QR code in your authenticator app (or enter the secret manually):
              </p>
              <div
                style={{
                  background: '#fff',
                  padding: '12px',
                  border: '1px solid #d6d4cb',
                  borderRadius: '4px',
                  width: 'fit-content',
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={enrolling.qrCode}
                  alt="Authenticator setup QR code"
                  style={{ width: '180px', height: '180px' }}
                />
              </div>
              <p className={styles.kpiHint}>
                Manual secret: <code>{enrolling.secret}</code>
              </p>
              <label className={styles.field}>
                2. Enter the 6-digit code shown in your app
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="000000"
                />
              </label>
              <div className={styles.filters}>
                <button type="submit" className={styles.btnPrimary} disabled={busy}>
                  Verify &amp; Enable 2FA
                </button>
                <button
                  type="button"
                  className={styles.btnOutline}
                  onClick={() => setEnrolling(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div>
              <button
                type="button"
                className={styles.btnPrimary}
                disabled={busy}
                onClick={startEnroll}
              >
                + Enroll Authenticator App
              </button>
            </div>
          )}
        </section>

        <section className={styles.panel} aria-labelledby="pw-heading">
          <h2 id="pw-heading">Change Password</h2>
          <p className={styles.kpiHint}>
            Use a unique passphrase of at least 12 characters. Never reuse passwords across company accounts.
          </p>
          {pwMsg && (
            <div className={pwMsg.ok ? styles.statusOk : styles.statusErr} role="status">
              {pwMsg.text}
            </div>
          )}
          <form onSubmit={updatePassword} style={{ display: 'grid', gap: '14px' }}>
            <label className={styles.field}>
              New password (min 12 chars)
              <input
                type="password"
                autoComplete="new-password"
                minLength={12}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </label>
            <label className={styles.field}>
              Confirm new password
              <input
                type="password"
                autoComplete="new-password"
                minLength={12}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </label>
            <div>
              <button type="submit" className={styles.btnDark} disabled={busy}>
                Update Password
              </button>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
