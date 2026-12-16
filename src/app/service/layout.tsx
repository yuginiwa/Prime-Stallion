import Link from 'next/link';
import { logoutAction } from '@/app/login/actions';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import styles from '@/app/estimates/estimates.module.css';

export default async function ServiceTechLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireCashflowSession({ nextPath: '/after-sales' });

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <div className={styles.brandGroup}>
            <Link href="/after-sales/calendar" className={styles.portalBack}>
              ‹ Visits
            </Link>
            <span className={styles.brand}>
              PRIME STALLION
              <span className={styles.brandSub}>Technician Work Order (Limited View)</span>
            </span>
          </div>

          <div className={styles.userBar}>
            <div className={styles.userMeta}>
              <strong>{session.profile.full_name}</strong>
              <span className={styles.rolePill}>{session.profile.role}</span>
            </div>
            <form action={logoutAction}>
              <button type="submit" className={styles.signOutBtn}>
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
