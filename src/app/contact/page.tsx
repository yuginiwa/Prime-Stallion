import Image from 'next/image';
import { Suspense } from 'react';
import { InquiryMessage } from '@/components/InquiryMessage';
import { Eyebrow, PageIntro } from '@/components/Sections';
import { company, siteOrigin } from '@/content/site';

export const metadata = {
  title: 'Discuss Your Project',
  description:
    'Contact Prime Stallion Construction and Development Inc. Build a structured project brief in seconds, scan our Messenger QR code, or message us directly.',
  alternates: { canonical: siteOrigin ? '/contact' : undefined },
};

export default function Contact() {
  return (
    <>
      <PageIntro
        label="Contact"
        title="Discuss your project."
        body="Share your project location and a short description of the work. Use the guided brief builder below to prepare a clear message for Messenger, or scan the QR code from your phone."
      />

      <section className="section wrap contact-grid">
        <div className="contact-panel">
          <div>
            <Eyebrow>Guided brief builder</Eyebrow>
            <h2 style={{ marginTop: '8px' }}>Build your Messenger inquiry</h2>
            <p style={{ color: 'var(--silver)', marginTop: '8px' }}>
              Select your service lane and location to generate a clean inquiry message. Nothing is stored on our servers — copy and paste directly into Messenger.
            </p>
          </div>
          <Suspense
            fallback={
              <a className="button primary" href={company.messenger}>
                Open Messenger
              </a>
            }
          >
            <InquiryMessage />
          </Suspense>
        </div>

        <div style={{ display: 'grid', gap: '20px' }}>
          <div className="qr-card">
            <Eyebrow>Direct mobile handoff</Eyebrow>
            <h3>Scan to message on Messenger</h3>
            <p style={{ color: 'var(--silver)', fontSize: '0.94rem' }}>
              Viewing on desktop? Point your phone camera at the official Prime Stallion Messenger QR code to open a chat right away.
            </p>
            <div className="qr-frame">
              <Image
                src={company.qrCode}
                alt="QR code to message Prime Stallion on Facebook Messenger"
                width={184}
                height={184}
              />
            </div>
            <a
              className="text-link"
              href={company.facebook}
              target="_blank"
              rel="noreferrer"
            >
              Visit our Facebook Page <span aria-hidden="true">↗</span>
            </a>
          </div>

          <div className="qr-card">
            <Eyebrow>What to send</Eyebrow>
            <h3>Three details that speed up your estimate</h3>
            <ol className="contact-steps">
              <li>
                <strong>Service lane:</strong> BUILD for new homes/structures, RENOVATE for existing homes/commercial interiors, DEVELOP for civil/roadworks/industrial slabs, or LANDSCAPE for outdoor works.
              </li>
              <li>
                <strong>Location:</strong> Your city, subdivision, or municipality is enough to start.
              </li>
              <li>
                <strong>Scope & readiness:</strong> What you want to build or change, target start window, and whether plans are ready.
              </li>
            </ol>
          </div>
        </div>
      </section>
    </>
  );
}
