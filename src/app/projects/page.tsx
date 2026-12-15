import { Suspense } from 'react';
import { PortfolioBrowser } from '@/components/PortfolioBrowser';
import { Eyebrow, PageIntro, ProjectCta, ProjectGrid } from '@/components/Sections';
import { projectStats, projects } from '@/content/projects';
import { company, siteOrigin } from '@/content/site';

export const metadata = {
  title: 'Projects Portfolio',
  description: `Explore all ${projects.length} completed and ongoing Prime Stallion construction, renovation, commercial, civil, and landscaping projects across Cavite, Nuvali, Batangas, and Metro Manila.`,
  alternates: { canonical: siteOrigin ? '/projects' : undefined },
};

export default function Projects() {
  return (
    <>
      <PageIntro
        label="See how we build"
        title="Project portfolio."
        body={`Browse ${projectStats.completed} completed projects and ${projectStats.ongoing} ongoing engagement across ${projectStats.provinces.length} provinces and metro areas. Filter by discipline or search by location and scope.`}
      />

      <section className="section light" aria-labelledby="portfolio-browser-title">
        <div className="wrap">
          <div className="section-heading">
            <div>
              <Eyebrow>All {projects.length} documented projects</Eyebrow>
              <h2 id="portfolio-browser-title">Explore our work.</h2>
            </div>
          </div>

          <Suspense fallback={<ProjectGrid items={projects} />}>
            <PortfolioBrowser items={projects} showSearch syncQuery />
          </Suspense>

          <div className="coverage-bar" aria-label="Areas served">
            <div>
              <strong className="mono" style={{ fontSize: '0.78rem', color: 'var(--gold-ink)' }}>
                PROJECT FOOTPRINT
              </strong>
              <p style={{ color: 'var(--paper-muted)', fontSize: '0.92rem', marginTop: '4px' }}>
                Proven project delivery across Southern Luzon, Metro Manila, and Central Luzon.
              </p>
            </div>
            <div className="coverage-tags">
              {company.regions.map((region) => (
                <span key={region}>{region}</span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <ProjectCta />
    </>
  );
}
