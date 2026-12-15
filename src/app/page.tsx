import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import { HeroMotion } from '@/components/HeroMotion';
import { PortfolioBrowser } from '@/components/PortfolioBrowser';
import { Eyebrow, ProjectCta, ProjectGrid, ServiceCard } from '@/components/Sections';
import { ceoMessage, processSteps, whyChooseUs } from '@/content/profile';
import { projects } from '@/content/projects';
import { services, siteOrigin } from '@/content/site';

export const metadata = {
  alternates: { canonical: siteOrigin ? '/' : undefined },
};

export default function Home() {
  return (
    <div className="home-page">
      <HeroMotion />

      <section id="services" aria-labelledby="services-title" className="section wrap">
        <div className="section-heading">
          <div>
            <Eyebrow>Our services</Eyebrow>
            <h2 id="services-title">Build. Renovate. Develop.</h2>
          </div>
          <p>
            Four integrated construction and development disciplines — from ground-up residences and custom interiors to civil roadworks and landscaping.
          </p>
        </div>
        <div className="service-grid service-grid-four">
          {services.map((service) => (
            <ServiceCard service={service} key={service.id} />
          ))}
        </div>
      </section>

      <section className="section light" aria-labelledby="selected-projects-title">
        <div className="wrap">
          <div className="section-heading">
            <div>
              <Eyebrow>See how we build</Eyebrow>
              <h2 id="selected-projects-title">Selected projects.</h2>
            </div>
            <Link className="text-link" href="/projects">
              View All {projects.length} Projects <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <Suspense fallback={<ProjectGrid limit={6} />}>
            <PortfolioBrowser items={projects} showSearch={false} limit={6} />
          </Suspense>
          <div className="actions">
            <Link className="button primary" href="/projects">
              Explore Complete Portfolio ({projects.length} Projects) <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="section section-elevated" aria-labelledby="why-choose-title">
        <div className="wrap">
          <div className="section-heading">
            <div>
              <Eyebrow>Our commitment</Eyebrow>
              <h2 id="why-choose-title">Why choose Prime Stallion.</h2>
            </div>
            <p>
              Every build combines engineering rigor, transparent communication, and dependable craftsmanship from groundworks to turnover.
            </p>
          </div>
          <div className="pillars-grid">
            {whyChooseUs.map((pillar) => (
              <article className="pillar-card" key={pillar.title}>
                <div className="pillar-thumb">
                  <Image
                    src={pillar.image}
                    alt={pillar.alt}
                    fill
                    sizes="(max-width: 580px) 100vw, (max-width: 960px) 50vw, 33vw"
                  />
                  <span className="pillar-num">{pillar.number}</span>
                </div>
                <div className="pillar-body">
                  <h3>{pillar.title}</h3>
                  <p>{pillar.body}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section light" aria-labelledby="process-title">
        <div className="wrap">
          <div className="section-heading">
            <div>
              <Eyebrow>How we work</Eyebrow>
              <h2 id="process-title">From first message to turnover.</h2>
            </div>
            <p>A straightforward four-step process built for local and remote property owners.</p>
          </div>
          <div className="process-grid">
            {processSteps.map((step) => (
              <article className="process-card" key={step.step}>
                <span className="process-step">STEP {step.step}</span>
                <h3>{step.title}</h3>
                <p>{step.summary}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section wrap" aria-labelledby="leadership-spotlight">
        <div className="ceo-layout">
          <div className="ceo-portrait">
            <Image
              src={ceoMessage.photo}
              alt={`${ceoMessage.name}, ${ceoMessage.role}`}
              fill
              sizes="(max-width: 960px) 280px, 320px"
            />
          </div>
          <div className="ceo-copy">
            <Eyebrow>Leadership</Eyebrow>
            <h2 id="leadership-spotlight">A message from our CEO.</h2>
            <p>{ceoMessage.paragraphs[0]}</p>
            <p>{ceoMessage.paragraphs[2]}</p>
            <div className="ceo-sig">
              <strong>{ceoMessage.name}</strong>
              <span>{ceoMessage.role}</span>
            </div>
            <div className="actions" style={{ marginTop: '8px' }}>
              <Link className="text-link" href="/about">
                Read Full Message & Meet the Team <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <ProjectCta />
    </div>
  );
}
