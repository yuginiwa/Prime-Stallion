import Link from 'next/link';
import { HeroMotion } from '@/components/HeroMotion';
import {
  Cue,
  HowWeWork,
  ProjectCard,
  ProjectCta,
  serviceLanes,
} from '@/components/Sections';
import { projects } from '@/content/projects';
import { siteOrigin } from '@/content/site';

export const metadata = {
  alternates: { canonical: siteOrigin ? '/' : undefined },
};

const selectedSlugs = [
  'avida-settings-nuvali',
  'carmona-renovation',
  'amaia-series-nuvali',
] as const;

export default function Home() {
  const selected = selectedSlugs
    .map((slug) => projects.find((p) => p.slug === slug))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <>
      <HeroMotion />

      <section className="wrap section selected">
        <div className="row heading">
          <h2>Selected Projects</h2>
          <Link className="under" href="/projects">
            View all<span> projects</span>
          </Link>
        </div>
        <div className="grid">
          {selected.map((project) => (
            <ProjectCard key={project.slug} project={project} />
          ))}
        </div>
      </section>

      <section className="dark services">
        <div className="wrap section split">
          <div>
            <Cue>Expertise</Cue>
            <h2>Our Services</h2>
            <Link className="under" href="/services">
              Explore services
            </Link>
          </div>
          <div className="serviceList">
            {serviceLanes.map((lane) => (
              <Link key={lane.key} href={`/services?lane=${lane.key}#scope`}>
                <h3>{lane.name}</h3>
                <p>{lane.description}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <HowWeWork />
      <ProjectCta />
    </>
  );
}
