import { NextResponse } from 'next/server';
import { buildVCard, getTeamContactBySlug } from '@/content/contacts';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get('to');

  let member;
  if (slug) {
    member = getTeamContactBySlug(slug);
    if (!member) {
      return NextResponse.json({ error: 'Contact not found.' }, { status: 404 });
    }
  }

  const { filename, body } = buildVCard(member, url.origin);

  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/vcard; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
