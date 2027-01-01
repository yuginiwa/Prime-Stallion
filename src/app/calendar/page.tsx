import { getCalendarDataset } from '@/lib/calendar/dal';
import { canEncode, isAdmin, requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { CalendarClient } from './CalendarClient';

export const dynamic = 'force-dynamic';

export default async function CalendarPage() {
  const session = await requireCashflowSession({ nextPath: '/calendar' });
  const dataset = await getCalendarDataset();
  const todayIso = getManilaTodayIso();

  return (
    <CalendarClient
      schemaReady={dataset.schemaReady}
      initialEvents={dataset.events}
      projects={dataset.projects}
      todayIso={todayIso}
      currentUserName={session.profile.full_name}
      canWrite={canEncode(session.profile.role)}
      isAdmin={isAdmin(session.profile.role)}
    />
  );
}
