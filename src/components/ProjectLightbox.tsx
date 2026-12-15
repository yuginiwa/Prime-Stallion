'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { photoPath, type ProjectPhoto } from '@/content/projects';

export function ProjectLightbox({
  slug,
  title,
  photos,
}: {
  slug: string;
  title: string;
  photos: ProjectPhoto[];
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (openIndex === null) return;
    closeBtnRef.current?.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpenIndex(null);
      } else if (e.key === 'ArrowRight') {
        setOpenIndex((prev) => (prev === null ? null : (prev + 1) % photos.length));
      } else if (e.key === 'ArrowLeft') {
        setOpenIndex((prev) => (prev === null ? null : (prev - 1 + photos.length) % photos.length));
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openIndex, photos.length]);

  function close() {
    setOpenIndex(null);
    lastTriggerRef.current?.focus();
  }

  const activePhoto = openIndex !== null ? photos[openIndex] : null;

  return (
    <>
      <div className="photo-grid">
        {photos.map((photo, index) => (
          <figure className="gallery-card" key={photo.file}>
            <button
              type="button"
              className="gallery-trigger"
              aria-label={`Expand ${photo.caption}`}
              onClick={(e) => {
                lastTriggerRef.current = e.currentTarget;
                setOpenIndex(index);
              }}
            >
              <Image
                src={photoPath(slug, photo.file)}
                alt={photo.alt}
                fill
                sizes="(max-width: 580px) 100vw, (max-width: 960px) 50vw, 33vw"
              />
              <span className="gallery-zoom-hint" aria-hidden="true">
                Expand ↗
              </span>
            </button>
            <figcaption>
              {photo.stage && <span className="gallery-stage-tag">{photo.stage}</span>}
              <span>{photo.caption}</span>
            </figcaption>
          </figure>
        ))}
      </div>

      {activePhoto && openIndex !== null && (
        <div
          className="lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${title} photo viewer`}
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <div className="lightbox-dialog">
            <div className="lightbox-bar">
              <p className="mono" style={{ fontSize: '0.82rem', color: 'var(--gold-bright)' }}>
                {String(openIndex + 1).padStart(2, '0')} / {String(photos.length).padStart(2, '0')}
                {activePhoto.stage ? ` · ${activePhoto.stage}` : ''}
              </p>
              <button
                ref={closeBtnRef}
                type="button"
                className="button outline"
                onClick={close}
              >
                Close (Esc)
              </button>
            </div>
            <div className="lightbox-stage">
              <Image
                src={photoPath(slug, activePhoto.file)}
                alt={activePhoto.alt}
                fill
                sizes="95vw"
              />
            </div>
            <div className="lightbox-footer">
              <p className="lightbox-caption">{activePhoto.caption}</p>
              {photos.length > 1 && (
                <div className="lightbox-nav">
                  <button
                    type="button"
                    className="button outline"
                    onClick={() =>
                      setOpenIndex((openIndex - 1 + photos.length) % photos.length)
                    }
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => setOpenIndex((openIndex + 1) % photos.length)}
                  >
                    Next →
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
