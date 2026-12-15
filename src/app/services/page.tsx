import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import { ScopeSelector } from '@/components/ScopeSelector';
import { getLanePhoto, serviceLanes } from '@/components/Sections';
import { siteOrigin } from '@/content/site';

export const metadata = {
  title: 'Services',
  description:
    'Design & build, renovation & interiors, civil & industrial works, and landscape & exterior services across Luzon.',
  alternates: { canonical: siteOrigin ? '/services' : undefined },
};

export default function Services() {
  return (
    <>
      <section className="wrap section">
        <h1 className="heading">Services</h1>
        <div className="grid four">
          {serviceLanes.map((lane) => {
            const img = getLanePhoto(lane);
            return (
              <Link className="card" key={lane.key} href={`/services?lane=${lane.key}#scope`}>
                <div className="photo">
                  <Image
                    src={img.src}
                    alt={img.alt}
                    fill
                    sizes="(max-width: 620px) 100vw, (max-width: 1060px) 50vw, 25vw"
                  />
                </div>
                <h3>{lane.name}</h3>
                <p>{lane.description}</p>
              </Link>
            );
          })}
        </div>
      </section>

      <Suspense fallback={null}>
        <ScopeSelector />
      </Suspense>
    </>
  );
}
