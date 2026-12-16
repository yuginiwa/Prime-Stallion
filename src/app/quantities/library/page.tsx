import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getQuantitiesLibraryDataset } from '@/lib/quantities/dal';
import { LibraryClient } from './LibraryClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Material & Rate Library' };

export default async function QuantitiesLibraryPage() {
  const [session, data] = await Promise.all([
    requireCashflowSession({ nextPath: '/quantities/library' }),
    getQuantitiesLibraryDataset('/quantities/library'),
  ]);

  return (
    <LibraryClient
      role={session.profile.role}
      materials={data.materials}
      templates={data.templates}
      todayIso={data.todayIso}
      schemaReady={data.schemaReady}
    />
  );
}
