import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getQuotationTemplatesDataset } from '@/lib/quotations/dal';
import { QuotationSettingsClient } from './QuotationSettingsClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Templates & Rules' };

export default async function QuotationSettingsPage() {
  const [session, data] = await Promise.all([
    requireCashflowSession({ nextPath: '/quotations/settings' }),
    getQuotationTemplatesDataset('/quotations/settings'),
  ]);

  return (
    <QuotationSettingsClient
      role={session.profile.role}
      templates={data.templates}
      schemaReady={data.schemaReady}
    />
  );
}
