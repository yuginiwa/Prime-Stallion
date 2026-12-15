import Image from 'next/image';
import Link from 'next/link';
import { type Service } from '@/content/site';
import { photoPath, projects, type Project, type ProjectCategory } from '@/content/projects';

export function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="eyebrow">{children}</p>;
}

export function PageIntro({ label, title, body }: { label: string; title: string; body: string }) {
  return (
    <section className="page-intro">
      <div className="wrap">
        <Eyebrow>{label}</Eyebrow>
        <h1>{title}</h1>
        <p className="lead">{body}</p>
      </div>
    </section>
  );
}

export function ServiceCard({ service }: { service: Service }) {
  return (
    <article className="service-card">
      <figure className="service-visual">
        <Image
          src={service.image}
          alt={service.imageAlt}
          fill
          sizes="(max-width: 580px) 94vw, (max-width: 1120px) 46vw, 23vw"
        />
        <figcaption>{service.imageCredit}</figcaption>
      </figure>
      <div className="service-card-copy">
        <Eyebrow>
          {service.number} · {service.name}
        </Eyebrow>
        <h3>{service.title}</h3>
        <p className="service-summary">{service.summary}</p>
        <Link className="text-link" href={`/services#${service.id}`}>
          Explore {service.name} <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </article>
  );
}

export function ProjectCard({ project }: { project: Project }) {
  return (
    <article className="project-card">
      <Link href={`/projects/${project.slug}`}>
        <div className="project-image">
          <Image
            src={photoPath(project.slug, project.photos[0].file)}
            alt={project.photos[0].alt}
            fill
            sizes="(max-width: 580px) 100vw, (max-width: 960px) 50vw, 33vw"
          />
          <div className="project-badges">
            <span className={project.status === 'Ongoing' ? 'badge-gold' : 'badge-dark'}>
              {project.status === 'Ongoing' ? 'Ongoing' : project.categoryLabel}
            </span>
            <span className="badge-dark">{project.year}</span>
          </div>
        </div>
        <div className="project-info">
          <p className="project-location">{project.location}</p>
          <h3>{project.title}</h3>
          <p className="project-summary">{project.summary}</p>
          <div className="project-card-foot">
            <span>
              {project.photos.length} {project.photos.length === 1 ? 'photo' : 'photos'}
            </span>
            <span>
              View project <span aria-hidden="true">↗</span>
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}

export function ProjectGrid({
  limit,
  category,
  items,
}: {
  limit?: number;
  category?: ProjectCategory;
  items?: Project[];
}) {
  const source = items ?? (category ? projects.filter((project) => project.category === category) : projects);
  return (
    <div className="project-grid">
      {source.slice(0, limit ?? source.length).map((project) => (
        <ProjectCard project={project} key={project.slug} />
      ))}
    </div>
  );
}

export function ProjectCta() {
  return (
    <section className="closing">
      <div className="wrap closing-row">
        <div>
          <Eyebrow>Start with your project</Eyebrow>
          <h2>Ready to build or renovate?</h2>
          <p>
            Share your location and project scope using our quick brief builder — copy your structured inquiry or scan our Messenger QR to talk directly with the team.
          </p>
        </div>
        <div className="actions" style={{ marginTop: 0 }}>
          <Link className="button primary" href="/contact">
            Discuss Your Project <span aria-hidden="true">↗</span>
          </Link>
          <Link className="button outline" href="/projects">
            Browse Portfolio
          </Link>
        </div>
      </div>
    </section>
  );
}
