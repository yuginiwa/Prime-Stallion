'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';
import { Icon } from '@/components/Icons';
import { photoPath, type ProjectPhoto } from '@/content/projects';

export function ProjectDetailGallery({
  slug,
  photos,
  coverOnly = false,
  onOpenIndex,
}: {
  slug: string;
  photos: ProjectPhoto[];
  coverOnly?: boolean;
  onOpenIndex: (index: number) => void;
}) {
  if (coverOnly) {
    const cover = photos[0];
    return (
      <button
        type="button"
        className="photo"
        aria-label="Enlarge cover photo"
        onClick={() => onOpenIndex(0)}
      >
        <Image
          src={photoPath(slug, cover.file)}
          alt={cover.alt}
          fill
          sizes="(max-width: 890px) 100vw, 52vw"
          preload
        />
        <Icon name="expand" />
      </button>
    );
  }

  return (
    <div className="gallery">
      {photos.map((photo, index) => (
        <button
          type="button"
          className="photo"
          key={photo.file}
          aria-label={`View photo ${index + 1}: ${photo.alt}`}
          onClick={() => onOpenIndex(index)}
        >
          <Image
            src={photoPath(slug, photo.file)}
            alt={photo.alt}
            fill
            sizes="(max-width: 620px) 100vw, (max-width: 890px) 50vw, 33vw"
          />
          <Icon name="expand" />
        </button>
      ))}
    </div>
  );
}

export function ProjectLightbox({
  slug,
  title,
  photos,
  openIndex,
  onClose,
  onMove,
}: {
  slug: string;
  title: string;
  photos: ProjectPhoto[];
  openIndex: number | null;
  onClose: () => void;
  onMove: (delta: number) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const isOpen = openIndex !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onMove(1);
      else if (e.key === 'ArrowLeft') onMove(-1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onMove]);

  const activeIndex = openIndex ?? 0;
  const active = photos[activeIndex] ?? photos[0];

  return (
    <dialog
      ref={dialogRef}
      id="lightbox"
      className="lightbox"
      aria-label={`${title} project gallery`}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      onTouchStart={(e) => {
        touchStart.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
        };
      }}
      onTouchEnd={(e) => {
        if (!touchStart.current) return;
        const dx = touchStart.current.x - e.changedTouches[0].clientX;
        const dy = Math.abs(touchStart.current.y - e.changedTouches[0].clientY);
        touchStart.current = null;
        if (Math.abs(dx) > 55 && dy < 60) onMove(dx > 0 ? 1 : -1);
      }}
    >
      {isOpen && (
        <div className="dialogInner">
          <button
            type="button"
            className="round exit"
            aria-label="Close gallery"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
          <button
            type="button"
            className="round"
            aria-label="Previous photo"
            onClick={() => onMove(-1)}
          >
            <Icon name="left" />
          </button>
          <figure>
            <div className="lightboxImgWrap">
              <Image
                src={photoPath(slug, active.file)}
                alt={active.alt}
                fill
                sizes="90vw"
              />
            </div>
            <figcaption aria-live="polite">
              {activeIndex + 1} / {photos.length} &nbsp; {active.alt}
            </figcaption>
          </figure>
          <button
            type="button"
            className="round"
            aria-label="Next photo"
            onClick={() => onMove(1)}
          >
            <Icon name="right" />
          </button>
        </div>
      )}
    </dialog>
  );
}
