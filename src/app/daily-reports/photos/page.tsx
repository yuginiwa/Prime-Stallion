import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getDcrDataset } from '@/lib/daily-reports/dal';
import { PhotosClient } from './PhotosClient';

export const dynamic = 'force-dynamic';

export default async function DailyReportsPhotosPage() {
  const [session, dataset] = await Promise.all([
    requireCashflowSession({ nextPath: '/daily-reports/photos' }),
    getDcrDataset(),
  ]);

  return <PhotosClient role={session.profile.role} dataset={dataset} />;
}
