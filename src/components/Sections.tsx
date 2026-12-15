import Image from 'next/image';
import Link from 'next/link';
import { photoPath, projects, type Project } from '@/content/projects';

const coverPhotoIndex: Record<string, number> = {
  'carmona-renovation': 7,
  'glass-house-loft': 1,
  'darkberry-cafe': 2,
  'cornerstone-executive-village': 1,
};

export function getCoverPhoto(project: Project) {
  const idx = coverPhotoIndex[project.slug] ?? 0;
  return project.photos[idx] ?? project.photos[0];
}

export const serviceLanes = [
  {
    key: 'build',
    name: 'Design & Build',
    description: 'New homes, lofts and cabins, from plans to turnover.',
    projectSlug: 'avida-settings-nuvali',
    photoIndex: 0,
  },
  {
    key: 'renovate',
    name: 'Renovation & Interiors',
    description: 'Extensions, interior fit-outs and custom cabinetry.',
    projectSlug: 'carmona-renovation',
    photoIndex: 7,
  },
  {
    key: 'develop',
    name: 'Civil & Industrial',
    description: 'Roads, drainage, site development and industrial floors.',
    projectSlug: 'fpip-batangas',
    photoIndex: 3,
  },
  {
    key: 'landscape',
    name: 'Landscape & Exterior',
    description: 'Walkways, planted spaces, gates and exterior lighting.',
    projectSlug: 'amaia-series-nuvali',
    photoIndex: 0,
  },
] as const;

export type ServiceLaneKey = (typeof serviceLanes)[number]['key'];

export function getLanePhoto(lane: (typeof serviceLanes)[number]) {
  const proj = projects.find((p) => p.slug === lane.projectSlug) ?? projects[0];
  const photo = proj.photos[lane.photoIndex] ?? proj.photos[0];
  return {
    src: photoPath(proj.slug, photo.file),
    alt: photo.alt,
  };
}

export function Cue({ children }: { children: React.ReactNode }) {
  return <div className="cue">{children}</div>;
}

export function ProjectCard({ project }: { project: Project }) {
  const cover = getCoverPhoto(project);
  return (
    <Link className="card" href={`/projects/${project.slug}`}>
      <div className="photo">
        <Image
          src={photoPath(project.slug, cover.file)}
          alt={cover.alt}
          fill
          sizes="(max-width: 620px) 100vw, (max-width: 890px) 50vw, 33vw"
        />
      </div>
      <h3>{project.title}</h3>
      <div className="meta">
        {project.location} <b>·</b> {project.year}
      </div>
    </Link>
  );
}

const workSteps = [
  ['Project brief', 'Share your location, plans and priorities.'],
  ['Site visit', 'We check access, dimensions and site conditions.'],
  ['Proposal', 'Review the scope, quantities and plans.'],
  ['Build & turnover', 'Follow progress through the final walkthrough.'],
] as const;

export function HowWeWork() {
  return (
    <section className="wrap section process">
      <h2>How we work</h2>
      <div>
        {workSteps.map(([title, desc]) => (
          <article key={title}>
            <h3>{title}</h3>
            <p>{desc}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function ProjectCta() {
  return (
    <section className="band">
      <div className="wrap row">
        <h2>Have a project in mind?</h2>
        <Link className="btn gold" href="/contact">
          Start a Project
        </Link>
      </div>
    </section>
  );
}
