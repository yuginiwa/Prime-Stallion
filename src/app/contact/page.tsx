import { Suspense } from 'react';
import { InquiryMessage } from '@/components/InquiryMessage';
import { company, siteOrigin } from '@/content/site';

export const metadata = {
  title: 'Start a Project',
  description:
    'Share your project details, generate a clean Messenger inquiry draft, or scan our Messenger QR code to message Prime Stallion.',
  alternates: { canonical: siteOrigin ? '/contact' : undefined },
};

export default function Contact() {
  return (
    <section className="wrap section contact">
      <h1>Start a Project</h1>
      <Suspense
        fallback={
          <a className="btn gold" href={company.messenger}>
            Open Messenger
          </a>
        }
      >
        <InquiryMessage />
      </Suspense>
    </section>
  );
}
