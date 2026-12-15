import type { Metadata, Viewport } from 'next';
import { DM_Sans, Space_Grotesk } from 'next/font/google';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { canIndex, company, siteOrigin } from '@/content/site';
import './globals.css';

const spaceFont = Space_Grotesk({
  subsets: ['latin'],
  weight: ['700'],
  variable: '--font-space',
  display: 'swap',
});

const dmFont = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-dm',
  display: 'swap',
});

const description =
  'Prime Stallion Construction and Development Inc. View residential builds, renovations, commercial fit-outs and site development projects across Luzon.';

export const viewport: Viewport = {
  themeColor: '#111211',
};

export const metadata: Metadata = {
  ...(siteOrigin ? { metadataBase: new URL(siteOrigin) } : {}),
  title: {
    default: 'Prime Stallion • Construction & Development',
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
    <html lang="en-PH" className={`${spaceFont.variable} ${dmFont.variable}`}>
      <body>
        <a href="#main-content" id="skip">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
