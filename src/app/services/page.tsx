import Link from 'next/link';
import { ScopeSelector } from '@/components/ScopeSelector';
import { Eyebrow, PageIntro, ProjectCta } from '@/components/Sections';
import { services, siteOrigin, type ServiceId } from '@/content/site';

export const metadata = {
  title: 'Services & Capabilities',
  description:
    'Explore Prime Stallion’s construction, interior renovation, civil site development, exterior landscaping, and specialized glass, aluminum, steel, and lighting capabilities.',
  alternates: { canonical: siteOrigin ? '/services' : undefined },
};

const servicePortfolioCategory: Record<ServiceId, string> = {
  build: 'build',
  renovate: 'renovate',
  develop: 'develop',
  landscape: 'ongoing',
};

export default function Services() {
  return (
    <>
      <PageIntro
        label="Our services"
        title="Build. Renovate. Develop."
        body="From ground-up residential design-build and bespoke interiors to civil roadworks, industrial slabs, and exterior landscaping — explore our capabilities and pick the exact items you need."
      />

      <section className="section wrap" aria-label="Core service lanes">
        <div className="service-grid">
          {services.map((service) => (
            <section className="service-card service-detail" key={service.id} id={service.id}>
              <Eyebrow>
                {service.number} · {service.name}
              </Eyebrow>
              <h2>{service.title}</h2>
              <p className="service-summary">{service.summary}</p>
              <h3>Services include</h3>
              <ul>
                {service.scope.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              {service.id === 'build' && (
                <p className="service-note">
                  For design-build projects, drawings and technical disciplines are signed and sealed by the appropriate licensed professionals.
                </p>
              )}
              <h3>What to share first</h3>
              <ul>
                {service.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              <div className="service-actions">
                <Link className="button primary" href={`/contact?service=${service.id}`}>
                  {service.cta} <span aria-hidden="true">↗</span>
                </Link>
                <Link
                  className="text-link"
                  href={`/projects?category=${servicePortfolioCategory[service.id]}`}
                >
                  View Matching Projects <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </section>
          ))}
        </div>
      </section>

      <section id="capabilities" className="section light" aria-labelledby="capabilities-title">
        <div className="wrap">
          <div className="section-heading">
            <div>
              <Eyebrow>Company profile capabilities</Eyebrow>
              <h2 id="capabilities-title">Full capabilities & scope builder</h2>
            </div>
            <p>
              All 32 specialized capabilities from our Company Profile. Click any items you need to pre-fill your inquiry brief.
            </p>
          </div>
          <ScopeSelector />
        </div>
      </section>

      <ProjectCta />
    </>
  );
}
