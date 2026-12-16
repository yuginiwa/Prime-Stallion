import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { getClientCareDataset } from '@/lib/client-care/dal';
import { CalendarClient } from './CalendarClient';

export const dynamic = 'force-dynamic';

export default async function AfterSalesCalendarPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/after-sales/calendar' }),
    getClientCareDataset(),
  ]);

  return (
    <CalendarClient
      role={session.profile.role}
      dataset={dataset}
      todayIso={getManilaTodayIso()}
    />
  );
}
