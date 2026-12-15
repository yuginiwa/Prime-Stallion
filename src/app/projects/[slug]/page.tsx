import { notFound } from 'next/navigation';
import { ProjectCaseStudyClient } from '@/components/ProjectCaseStudyClient';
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
    title: selected.title,
    description: selected.summary,
    alternates: { canonical: siteOrigin ? `/projects/${slug}` : undefined },
    ...(siteOrigin
      ? {
          openGraph: {
            title: selected.title,
            description: selected.summary,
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

  const nextProject = projects[(index + 1) % projects.length];

  return <ProjectCaseStudyClient project={project} nextProject={nextProject} />;
}
