'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Icon } from '@/components/Icons';
import { ProjectDetailGallery, ProjectLightbox } from '@/components/ProjectLightbox';
import { Cue } from '@/components/Sections';
import type { Project } from '@/content/projects';

export function ProjectCaseStudyClient({
  project,
  nextProject,
}: {
  project: Project;
  nextProject: Project;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const handleOpen = useCallback((i: number) => {
    setOpenIndex(i);
  }, []);

  const handleClose = useCallback(() => {
    setOpenIndex(null);
  }, []);

  const handleMove = useCallback(
    (delta: number) => {
      setOpenIndex((prev) =>
        prev === null ? 0 : (prev + delta + project.photos.length) % project.photos.length,
      );
    },
    [project.photos.length],
  );

  return (
    <>
      <section className="wrap section detail">
        <Link className="back" href="/projects">
          <Icon name="grid" />
          All projects
        </Link>

        <div className="split projectTop">
          <div>
            <Cue>{project.categoryLabel}</Cue>
            <h1>{project.title}</h1>
            <div className="meta">
              {project.location} <b>·</b> {project.year}
            </div>
            <p className="lede">{project.summary}</p>
            <Link className="btn black" href={`/contact?project=${project.slug}`}>
              Discuss a Similar Project
            </Link>
          </div>

          <ProjectDetailGallery
            slug={project.slug}
            photos={project.photos}
            coverOnly
            onOpenIndex={handleOpen}
          />
        </div>

        <div className="row heading">
          <h2>Gallery</h2>
          <span>
            {project.photos.length} {project.photos.length === 1 ? 'photo' : 'photos'}
          </span>
        </div>

        <ProjectDetailGallery
          slug={project.slug}
          photos={project.photos}
          onOpenIndex={handleOpen}
        />

        <div className="row next">
          <span>Next project</span>
          <Link className="under" href={`/projects/${nextProject.slug}`}>
            {nextProject.title}
          </Link>
        </div>
      </section>

      <ProjectLightbox
        slug={project.slug}
        title={project.title}
        photos={project.photos}
        openIndex={openIndex}
        onClose={handleClose}
        onMove={handleMove}
      />
    </>
  );
}
