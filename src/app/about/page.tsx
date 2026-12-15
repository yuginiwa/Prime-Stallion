import Image from 'next/image';
import Link from 'next/link';
import { Eyebrow, PageIntro, ProjectCta } from '@/components/Sections';
import {
  aboutStory,
  ceoMessage,
  milestones,
  team,
  whyChooseUs,
} from '@/content/profile';
import { company, siteOrigin } from '@/content/site';

export const metadata = {
  title: 'About the Company',
  description:
    'Meet the Prime Stallion leadership and project team, read the message from CEO Engr. Annalyn Toledo, and learn about our roots since August 2021 in Dasmariñas, Cavite.',
  alternates: { canonical: siteOrigin ? '/about' : undefined },
};

export default function About() {
  return (
    <>
      <PageIntro
        label="Company profile"
        title="About Prime Stallion."
        body={`${company.name} — ${company.tagline}`}
      />

      <section className="wrap section" aria-labelledby="our-story">
        <div className="about-strip">
          <div>
            <Eyebrow>Our story</Eyebrow>
            <h2 id="our-story">Rooted in Cavite. Built to endure.</h2>
            <blockquote className="commitment-quote">
              “{aboutStory.commitmentQuote}”
            </blockquote>
          </div>
          <div>
            <p>{aboutStory.lead}</p>
            <p>{aboutStory.body}</p>
            <div className="actions" style={{ marginTop: '8px' }}>
              <Link className="text-link" href="/services#capabilities">
                Explore all 32 capabilities <span aria-hidden="true">↗</span>
              </Link>
              <Link className="text-link" href="/projects">
                Explore all 20 projects <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>
        </div>

        <div className="timeline-grid" aria-label="Company milestones">
          {milestones.map((item) => (
            <article className="timeline-item" key={item.year}>
              <span className="timeline-year">{item.year}</span>
              <h3>{item.title}</h3>
              <p>{item.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section section-elevated" aria-labelledby="ceo-message-title">
        <div className="wrap ceo-layout">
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
            <h2 id="ceo-message-title">A message from our CEO.</h2>
            {ceoMessage.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            <div className="ceo-sig">
              <strong>{ceoMessage.name}</strong>
              <span>{ceoMessage.role}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section light" aria-labelledby="our-team">
        <div className="wrap">
          <div className="section-heading">
            <div>
              <Eyebrow>Leadership & project team</Eyebrow>
              <h2 id="our-team">Meet the team.</h2>
            </div>
            <p>
              Licensed engineers, architects, quantity surveyors, and site leaders guiding every project from planning to handover.
            </p>
          </div>
          <ul className="team-grid" role="list">
            {team.map((member) => (
              <li className="team-card" key={member.name}>
                <div className="team-photo">
                  <Image
                    src={member.photo}
                    alt={`${member.name} — ${member.role}`}
                    fill
                    sizes="(max-width: 580px) 100vw, (max-width: 960px) 50vw, 30vw"
                  />
                </div>
                <div className="team-meta">
                  <h3>{member.name}</h3>
                  <p className="team-role">{member.role}</p>
                  <p className="team-focus">{member.focus}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section wrap" aria-labelledby="about-pillars">
        <div className="section-heading">
          <div>
            <Eyebrow>Why choose us</Eyebrow>
            <h2 id="about-pillars">Five pillars behind every build.</h2>
          </div>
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
      </section>

      <ProjectCta />
    </>
  );
}
