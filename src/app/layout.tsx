import type { Metadata } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans, Space_Grotesk } from 'next/font/google';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { canIndex, company, siteOrigin } from '@/content/site';
import './globals.css';

const displayFont = Space_Grotesk({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const bodyFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const monoFont = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

const description =
  'Prime Stallion Construction and Development Inc. — Residential design-build, renovations, commercial fit-outs, civil works, and landscaping across Cavite, Nuvali, Batangas, and Metro Manila.';

export const metadata: Metadata = {
  ...(siteOrigin ? { metadataBase: new URL(siteOrigin) } : {}),
  title: {
    default: 'Prime Stallion | Construction, Renovation & Development',
    template: '%s | Prime Stallion',
  },
  description,
  robots: { index: canIndex, follow: canIndex },
  openGraph: {
    type: 'website',
    locale: 'en_PH',
    siteName: company.name,
    description,
    ...(siteOrigin ? { images: ['/brand/share.webp'] } : {}),
  },
  icons: { icon: '/brand/prime-stallion.png' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en-PH"
      className={`${displayFont.variable} ${bodyFont.variable} ${monoFont.variable}`}
    >
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main-content">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
