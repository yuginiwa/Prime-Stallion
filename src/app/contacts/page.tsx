import type { Metadata, Viewport } from 'next';
import { companyContact, getTeamContactBySlug } from '@/content/contacts';
import { siteOrigin } from '@/content/site';
import { ContactsCardClient } from './ContactsCardClient';

export const viewport: Viewport = {
  themeColor: '#0f100e',
};

interface ContactsPageProps {
  searchParams: Promise<{ to?: string | string[] }>;
}

function resolveSlugParam(to?: string | string[]): string | undefined {
  if (!to) return undefined;
  return Array.isArray(to) ? to[0] : to;
}

export async function generateMetadata({ searchParams }: ContactsPageProps): Promise<Metadata> {
  const params = await searchParams;
  const slug = resolveSlugParam(params.to);
  const member = getTeamContactBySlug(slug);

  if (member) {
    return {
      title: `${member.name} — Contact Card`,
      description: `Save ${member.name} (${member.role}) from ${companyContact.name} directly to your phone contacts.`,
      alternates: siteOrigin ? { canonical: `/contacts?to=${encodeURIComponent(member.slug)}` } : undefined,
      openGraph: {
        title: `${member.name} | ${companyContact.shortName}`,
        description: `${member.role} · ${companyContact.name}`,
        type: 'profile',
      },
    };
  }

  return {
    title: 'Contacts & NFC Card',
    description: `Tap to save ${companyContact.name} and connect with our leadership team in one click.`,
    alternates: siteOrigin ? { canonical: '/contacts' } : undefined,
    openGraph: {
      title: `${companyContact.name} — Digital Business Card`,
      description: `${companyContact.tagline} Save our contact card straight to your phone.`,
      type: 'website',
    },
  };
}

export default async function ContactsPage({ searchParams }: ContactsPageProps) {
  const params = await searchParams;
  const slug = resolveSlugParam(params.to);

  return <ContactsCardClient initialSlug={slug} />;
}
