import { team } from '@/content/profile';
import { company, siteOrigin } from '@/content/site';

export interface CompanyContact {
  name: string;
  shortName: string;
  tagline: string;
  founded: string;
  headquarters: string;
  /** Optional street address (fill in when ready). */
  streetAddress: string;
  city: string;
  province: string;
  postalCode: string;
  country: string;
  /** Optional public landline number, e.g. '+63 46 123 4567' */
  phone: string;
  /** Optional public mobile number, e.g. '+63 917 123 4567' */
  mobile: string;
  /** Optional public business email, e.g. 'hello@primestallion.ph' */
  email: string;
  /** Optional public office hours, e.g. 'Mon–Sat · 8:00 AM – 5:00 PM' */
  officeHours: string;
  website: string;
  facebook: string;
  messenger: string;
  qrCode: string;
  regions: readonly string[];
  summary: string;
}

export interface TeamContact {
  slug: string;
  name: string;
  firstName: string;
  lastName: string;
  prefix?: string;
  role: string;
  photo: string;
  focus: string;
  /** Optional direct public phone/mobile for this team member. */
  phone: string;
  /** Optional direct public email for this team member. */
  email: string;
  /** Optional direct Messenger link; falls back to company Messenger. */
  messenger?: string;
}

const FALLBACK_PUBLIC_ORIGIN = 'https://primestallion.com.ph';

export function getPublicOrigin(requestOrigin?: string): string {
  if (siteOrigin) return siteOrigin;
  if (requestOrigin && /^https?:\/\//.test(requestOrigin)) return requestOrigin.replace(/\/$/, '');
  return FALLBACK_PUBLIC_ORIGIN;
}

/**
 * Single source of truth for the public NFC Digital Business Card (/contacts).
 * Leave phone/mobile/email/streetAddress blank until confirmed public values are provided.
 * Do NOT place internal admin login emails here.
 */
export const companyContact: CompanyContact = {
  name: company.name,
  shortName: company.shortName,
  tagline: company.tagline,
  founded: company.founded,
  headquarters: company.headquarters,
  streetAddress: '',
  city: 'Dasmariñas',
  province: 'Cavite',
  postalCode: '',
  country: 'Philippines',
  phone: '',
  mobile: '',
  email: '',
  officeHours: '',
  website: siteOrigin ?? '',
  facebook: company.facebook,
  messenger: company.messenger,
  qrCode: company.qrCode,
  regions: company.regions,
  summary:
    'Design-build, residential construction, renovations, commercial fit-outs, civil works, and landscaping across Luzon.',
};

const memberDirectoryMeta: Record<
  string,
  Pick<TeamContact, 'slug' | 'firstName' | 'lastName' | 'prefix' | 'phone' | 'email' | 'messenger'>
> = {
  'Engr. Annalyn Toledo': {
    slug: 'annalyn',
    prefix: 'Engr.',
    firstName: 'Annalyn',
    lastName: 'Toledo',
    phone: '',
    email: '',
  },
  'Engr. Martin Bajaro': {
    slug: 'martin',
    prefix: 'Engr.',
    firstName: 'Martin',
    lastName: 'Bajaro',
    phone: '',
    email: '',
  },
  'Charnel Jongco': {
    slug: 'charnel',
    firstName: 'Charnel',
    lastName: 'Jongco',
    phone: '',
    email: '',
  },
  'Arch. Dianne Bajaro': {
    slug: 'dianne',
    prefix: 'Arch.',
    firstName: 'Dianne',
    lastName: 'Bajaro',
    phone: '',
    email: '',
  },
  'Engr. Charlotte Jongco': {
    slug: 'charlotte',
    prefix: 'Engr.',
    firstName: 'Charlotte',
    lastName: 'Jongco',
    phone: '',
    email: '',
  },
  'Carl Vincent Baydo': {
    slug: 'carl',
    firstName: 'Carl Vincent',
    lastName: 'Baydo',
    phone: '',
    email: '',
  },
};

export const teamContacts: readonly TeamContact[] = team.map((member) => {
  const meta = memberDirectoryMeta[member.name];
  if (!meta) {
    const parts = member.name.split(' ');
    const lastName = parts.pop() ?? member.name;
    return {
      slug: member.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
      firstName: parts.join(' ') || lastName,
      lastName,
      role: member.role,
      name: member.name,
      photo: member.photo,
      focus: member.focus,
      phone: '',
      email: '',
    };
  }
  return {
    ...meta,
    name: member.name,
    role: member.role,
    photo: member.photo,
    focus: member.focus,
  };
});

export function getTeamContactBySlug(slug?: string | null): TeamContact | undefined {
  if (!slug) return undefined;
  const normalized = slug.trim().toLowerCase();
  return teamContacts.find((member) => member.slug === normalized);
}

export function formatPhoneHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '';
}

export function getFullAddress(contact: CompanyContact = companyContact): string {
  return [contact.streetAddress, contact.city, contact.province, contact.postalCode, contact.country]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
}

function escapeVCardValue(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('\r\n', '\\n')
    .replaceAll('\n', '\\n')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,');
}

function formatSlugFilename(value: string): string {
  return value
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export interface VCardResult {
  filename: string;
  body: string;
}

export function buildVCard(member?: TeamContact, requestOrigin?: string): VCardResult {
  const origin = getPublicOrigin(requestOrigin);
  const lines: string[] = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'PRODID:-//Prime Stallion Construction and Development Inc.//NFC Contacts//EN',
  ];

  const adr = [
    '',
    '',
    escapeVCardValue(companyContact.streetAddress),
    escapeVCardValue(companyContact.city),
    escapeVCardValue(companyContact.province),
    escapeVCardValue(companyContact.postalCode),
    escapeVCardValue(companyContact.country),
  ].join(';');

  if (member) {
    lines.push(
      `N:${escapeVCardValue(member.lastName)};${escapeVCardValue(member.firstName)};;${escapeVCardValue(member.prefix ?? '')};`,
      `FN:${escapeVCardValue(member.name)}`,
      `ORG:${escapeVCardValue(companyContact.name)}`,
      `TITLE:${escapeVCardValue(member.role)}`,
    );

    const directPhone = member.phone.trim();
    const fallbackMobile = companyContact.mobile.trim();
    const fallbackPhone = companyContact.phone.trim();
    if (directPhone) {
      lines.push(`TEL;TYPE=CELL,VOICE:${directPhone}`);
    } else if (fallbackMobile) {
      lines.push(`TEL;TYPE=CELL,VOICE:${fallbackMobile}`);
    }
    if (fallbackPhone && fallbackPhone !== directPhone) {
      lines.push(`TEL;TYPE=WORK,VOICE:${fallbackPhone}`);
    }

    const email = member.email.trim() || companyContact.email.trim();
    if (email) {
      lines.push(`EMAIL;TYPE=INTERNET,WORK:${email}`);
    }

    lines.push(
      `ADR;TYPE=WORK:${adr}`,
      `URL:${origin}/contacts?to=${encodeURIComponent(member.slug)}`,
      `URL;TYPE=Company:${origin}`,
      `X-SOCIALPROFILE;TYPE=facebook:${companyContact.facebook}`,
      `X-SOCIALPROFILE;TYPE=messenger:${member.messenger ?? companyContact.messenger}`,
      `NOTE:${escapeVCardValue(`${member.role} at ${companyContact.name}. ${member.focus} ${companyContact.tagline}`)}`,
      'END:VCARD',
    );

    return {
      filename: `${formatSlugFilename(member.name)}-Prime-Stallion.vcf`,
      body: `${lines.join('\r\n')}\r\n`,
    };
  }

  lines.push(
    `N:${escapeVCardValue(companyContact.shortName)};;;;`,
    `FN:${escapeVCardValue(companyContact.name)}`,
    `ORG:${escapeVCardValue(companyContact.name)}`,
    'X-ABShowAs:COMPANY',
  );

  if (companyContact.phone.trim()) {
    lines.push(`TEL;TYPE=WORK,VOICE:${companyContact.phone.trim()}`);
  }
  if (companyContact.mobile.trim()) {
    lines.push(`TEL;TYPE=CELL,VOICE:${companyContact.mobile.trim()}`);
  }
  if (companyContact.email.trim()) {
    lines.push(`EMAIL;TYPE=INTERNET,WORK:${companyContact.email.trim()}`);
  }

  lines.push(
    `ADR;TYPE=WORK:${adr}`,
    `URL:${origin}/contacts`,
    `URL;TYPE=Website:${origin}`,
    `X-SOCIALPROFILE;TYPE=facebook:${companyContact.facebook}`,
    `X-SOCIALPROFILE;TYPE=messenger:${companyContact.messenger}`,
    `NOTE:${escapeVCardValue(`${companyContact.tagline} — ${companyContact.summary} Serving: ${companyContact.regions.join(', ')}.`)}`,
    'END:VCARD',
  );

  return {
    filename: 'Prime-Stallion-Construction.vcf',
    body: `${lines.join('\r\n')}\r\n`,
  };
}
