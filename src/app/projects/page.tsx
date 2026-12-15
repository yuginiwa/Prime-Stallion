import { Suspense } from 'react';
import { PortfolioBrowser } from '@/components/PortfolioBrowser';
import { ProjectCard, ProjectCta } from '@/components/Sections';
import { projects } from '@/content/projects';
import { siteOrigin } from '@/content/site';

export const metadata = {
  title: 'Projects',
  description:
    'Explore all 20 Prime Stallion residential builds, renovations, commercial fit-outs, civil roadworks, and site development projects across Luzon.',
  alternates: { canonical: siteOrigin ? '/projects' : undefined },
};

export default function Projects() {
  return (
    <>
      <section className="wrap section portfolio">
        <h1>Projects</h1>
        <Suspense
          fallback={
            <div className="grid" id="cards">
              {projects.map((p) => (
                <ProjectCard key={p.slug} project={p} />
              ))}
            </div>
          }
        >
          <PortfolioBrowser items={projects} />
        </Suspense>
      </section>
      <ProjectCta />
    </>
  );
}
