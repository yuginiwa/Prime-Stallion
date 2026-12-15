'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icons';
import { photoPath, projects } from '@/content/projects';

type HeroSlide = {
  key: string;
  src: string;
  alt: string;
  label: string;
  href?: string;
};

const slideSlugs = [
  'avida-settings-nuvali',
  'carmona-renovation',
  'amaia-series-nuvali',
  'fpip-batangas',
] as const;

const heroSlides: HeroSlide[] = [
  {
    key: 'residential-concept',
    src: '/hero/residential-concept.webp',
    alt: 'Architectural concept of a contemporary tropical home at dusk',
    label: 'Residential concept',
  },
  ...slideSlugs.map((slug) => {
    const p = projects.find((item) => item.slug === slug)!;
    return {
      key: p.slug,
      src: photoPath(p.slug, p.photos[0].file),
      alt: p.photos[0].alt,
      label: p.title,
      href: `/projects/${p.slug}`,
    };
  }),
];

export function HeroMotion() {
  const [slide, setSlide] = useState(0);
  const [playing, setPlaying] = useState(false);
  const heroRef = useRef<HTMLElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const step = useCallback((offset: number) => {
    setSlide((prev) => (prev + offset + heroSlides.length) % heroSlides.length);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) step(1);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [playing, step]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (document.querySelector('dialog[open]')) return;
      const heroHeight = heroRef.current?.offsetHeight ?? 0;
      if (window.scrollY < heroHeight) {
        setPlaying(false);
        step(e.key === 'ArrowRight' ? 1 : -1);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step]);

  const active = heroSlides[slide] ?? heroSlides[0];
  const counter = String(slide + 1).padStart(2, '0');
  const total = String(heroSlides.length).padStart(2, '0');
  const progressWidth = `${((slide + 1) / heroSlides.length) * 100}%`;

  return (
    <section
      ref={heroRef}
      className="hero"
      aria-label="Architectural showcase"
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
        if (Math.abs(dx) > 55 && dy < 60) {
          setPlaying(false);
          step(dx > 0 ? 1 : -1);
        }
      }}
    >
      <div className="stage">
        <Image
          key={active.key}
          src={active.src}
          alt={active.alt}
          fill
          sizes="100vw"
          preload={slide === 0}
        />
      </div>

      <div className="wrap heroBody">
        <div className="intro">
          <div className="cue">Design &nbsp; · &nbsp; Build &nbsp; · &nbsp; Renovate</div>
          <h1>
            Building Strength.
            <br />
            <span>Creating Legacy.</span>
          </h1>
          <div className="buttons">
            <Link className="btn gold" href="/projects">
              Explore Projects
            </Link>
            <Link className="btn ghost" href="/services">
              Our Services
            </Link>
          </div>
        </div>

        <div className="controls">
          <div className="slideIndex">
            <span id="counter">{counter}</span>
            <div className="track">
              <div style={{ width: progressWidth }} />
            </div>
            {total}
            <button
              type="button"
              className="motion"
              aria-label={playing ? 'Pause slideshow' : 'Play slideshow'}
              aria-pressed={playing}
              onClick={() => setPlaying((p) => !p)}
            >
              <Icon name={playing ? 'pause' : 'play'} />
            </button>
          </div>

          <div className="row slideRight">
            <div id="label" aria-live="polite">
              {active.href ? (
                <Link href={active.href}>{active.label}</Link>
              ) : (
                active.label
              )}
            </div>
            <button
              type="button"
              className="round"
              aria-label="Previous slide"
              onClick={() => {
                setPlaying(false);
                step(-1);
              }}
            >
              <Icon name="left" />
            </button>
            <button
              type="button"
              className="round"
              aria-label="Next slide"
              onClick={() => {
                setPlaying(false);
                step(1);
              }}
            >
              <Icon name="right" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
