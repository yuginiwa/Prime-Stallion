import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProjectLightbox } from '@/components/ProjectLightbox';
import { Eyebrow } from '@/components/Sections';
import { photoPath, projects } from '@/content/projects';
import { siteOrigin } from '@/content/site';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => projects.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const selected = projects.find((p) => p.slug === slug);
  if (!selected) return {};
  return {
    title: `${selected.title} — ${selected.location}`,
    description: selected.description,
    alternates: { canonical: siteOrigin ? `/projects/${slug}` : undefined },
    ...(siteOrigin
      ? {
          openGraph: {
            title: selected.title,
            description: selected.description,
            images: [photoPath(slug, selected.photos[0].file)],
          },
        }
      : {}),
  };
}

export default async function CaseStudy({ params }: Props) {
  const { slug } = await params;
  const index = projects.findIndex((p) => p.slug === slug);
  const project = projects[index];
  if (!project) notFound();

  const cover = project.photos[0];
  const prevProject = projects[(index - 1 + projects.length) % projects.length];
  const nextProject = projects[(index + 1) % projects.length];
  const inquiryHref = `/contact?service=${project.lane}&ref=${encodeURIComponent(project.title)}`;

  return (
    <>
      <section className="page-intro">
        <div className="wrap detail-layout">
          <div>
            <Link className="text-link back-link" href="/projects">
              ← All Projects
            </Link>
            <Eyebrow>
              {project.location} · {project.categoryLabel}
            </Eyebrow>
            <h1>{project.title}</h1>
            <p className="lead">{project.description}</p>
            <div className="detail-meta-pills" aria-label="Project metadata">
              <span>{project.status}</span>
              <span>{project.year}</span>
              <span>{project.province}</span>
              <span>
                {project.photos.length} {project.photos.length === 1 ? 'Photo' : 'Photos'}
              </span>
            </div>
            <div className="actions">
              <Link className="button primary" href={inquiryHref}>
                Discuss a Similar Project <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>

          <div className="detail-cover">
            <Image
              src={photoPath(slug, cover.file)}
              alt={cover.alt}
              fill
              sizes="(max-width: 960px) 100vw, 50vw"
              preload
            />
          </div>
        </div>
      </section>

      <section className="section light" aria-labelledby="scope-heading">
        <div className="wrap">
          <div className="section-heading">
            <div>
              <Eyebrow>{project.statusDetail}</Eyebrow>
              <h2 id="scope-heading">Project scope & gallery</h2>
            </div>
            <p>Click any photograph to open full-screen view with keyboard navigation.</p>
          </div>

          <ul className="scope-list">
            {project.scope.map((scope) => (
              <li key={scope}>{scope}</li>
            ))}
          </ul>

          <ProjectLightbox slug={slug} title={project.title} photos={project.photos} />

          <nav className="project-pager" aria-label="Adjacent projects">
            <Link className="text-link" href={`/projects/${prevProject.slug}`}>
              ← {prevProject.title}
            </Link>
            <Link className="text-link" href={`/projects/${nextProject.slug}`}>
              {nextProject.title} →
            </Link>
          </nav>
        </div>
      </section>

      <section className="closing">
        <div className="wrap closing-row">
          <div>
            <Eyebrow>
              {project.lane === 'build'
                ? 'Planning a new build?'
                : project.lane === 'develop'
                  ? 'Planning civil or industrial work?'
                  : project.lane === 'landscape'
                    ? 'Planning exterior or landscape works?'
                    : 'Planning a renovation or fit-out?'}
            </Eyebrow>
            <h2>Tell us about your project.</h2>
            <p>
              Reference {project.title} directly in your inquiry so our team knows the style and scope you have in mind.
            </p>
          </div>
          <Link className="button primary" href={inquiryHref}>
            Discuss a Similar Project <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </section>
    </>
  );
}
