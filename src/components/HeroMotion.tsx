'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { heroShowcaseProjects, photoPath } from '@/content/projects';
import { heroStats } from '@/content/site';

type BlueprintNode = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  kind: 'node' | 'prism';
  phase: number;
};

export function HeroMotion() {
  const slides = heroShowcaseProjects;
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef({ x: 0.5, y: 0.5 });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const motionActive = !paused && !reducedMotion;

  // Auto-advance the architectural project showcase reel
  useEffect(() => {
    if (!motionActive || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [motionActive, slides.length]);

  // Procedural kinetic architectural blueprint canvas (isometric prisms, truss lines, drafting nodes)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const nodes: BlueprintNode[] = Array.from({ length: 24 }, (_, idx) => ({
      x: ((idx * 137.5) % 100) / 100,
      y: ((idx * 61.8) % 100) / 100,
      vx: ((idx % 2 === 0 ? 1 : -1) * (0.00018 + (idx % 5) * 0.00005)),
      vy: ((idx % 3 === 0 ? -1 : 1) * (0.00014 + (idx % 4) * 0.00004)),
      size: idx % 4 === 0 ? 18 + (idx % 3) * 8 : 2.2,
      kind: idx % 4 === 0 ? 'prism' : 'node',
      phase: idx * 0.85,
    }));

    function resize() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawIsometricBox(cx: number, cy: number, r: number, alpha: number) {
      if (!ctx) return;
      const dx = r * 0.866;
      const dy = r * 0.5;
      ctx.strokeStyle = `rgba(208, 178, 97, ${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      // Top diamond
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + dx, cy - dy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx - dx, cy - dy);
      ctx.closePath();
      // Vertical structural edges
      ctx.moveTo(cx - dx, cy - dy);
      ctx.lineTo(cx - dx, cy + dy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx + dx, cy + dy);
      ctx.lineTo(cx + dx, cy - dy);
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy + r);
      ctx.stroke();
    }

    function render(time: number) {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      const px = (pointerRef.current.x - 0.5) * 24;
      const py = (pointerRef.current.y - 0.5) * 18;

      // Update positions only when motion is active
      if (motionActive) {
        for (const n of nodes) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < -0.05) n.x = 1.05;
          if (n.x > 1.05) n.x = -0.05;
          if (n.y < -0.05) n.y = 1.05;
          if (n.y > 1.05) n.y = -0.05;
        }
      }

      const coords = nodes.map((n) => ({
        x: n.x * width + px * (n.kind === 'prism' ? 1.1 : 0.5),
        y: n.y * height + py * (n.kind === 'prism' ? 1.1 : 0.5),
        node: n,
      }));

      // Connecting structural truss vectors
      const maxDist = Math.min(230, Math.max(130, width * 0.16));
      for (let i = 0; i < coords.length; i++) {
        for (let j = i + 1; j < coords.length; j++) {
          const dx = coords[i].x - coords[j].x;
          const dy = coords[i].y - coords[j].y;
          const dist = Math.hypot(dx, dy);
          if (dist < maxDist) {
            const alpha = (1 - dist / maxDist) * 0.2;
            ctx.strokeStyle = `rgba(208, 178, 97, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(coords[i].x, coords[i].y);
            ctx.lineTo(coords[j].x, coords[j].y);
            ctx.stroke();
          }
        }
      }

      // Draw nodes and moving isometric building wireframes
      for (const { x, y, node } of coords) {
        if (node.kind === 'prism') {
          const pulse = motionActive ? Math.sin(time * 0.0012 + node.phase) * 0.08 : 0;
          drawIsometricBox(x, y, node.size, 0.24 + pulse);
        } else {
          ctx.fillStyle = 'rgba(231, 204, 126, 0.55)';
          ctx.beginPath();
          ctx.arc(x, y, node.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (motionActive) {
        rafId = window.requestAnimationFrame(render);
      }
    }

    function onPointerMove(e: PointerEvent) {
      if (!motionActive || e.pointerType !== 'mouse') return;
      pointerRef.current = {
        x: e.clientX / Math.max(1, window.innerWidth),
        y: e.clientY / Math.max(1, window.innerHeight),
      };
    }

    resize();
    render(0);
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [motionActive]);

  const currentSlide = slides[activeIndex] ?? slides[0];

  return (
    <section className="hero-kinetic" aria-labelledby="hero-title">
      <div className="hero-canvas-layer" aria-hidden="true">
        <div className="hero-grid-overlay" />
        <canvas ref={canvasRef} className="hero-blueprint-canvas" />
        <div className="hero-floating-shapes">
          <span
            className="hero-shape hero-shape-1"
            style={{ animationPlayState: motionActive ? 'running' : 'paused' }}
          />
          <span
            className="hero-shape hero-shape-2"
            style={{ animationPlayState: motionActive ? 'running' : 'paused' }}
          />
          <span
            className="hero-shape hero-shape-3"
            style={{ animationPlayState: motionActive ? 'running' : 'paused' }}
          />
        </div>
      </div>

      <div className="wrap hero-stage">
        <div className="hero-grid">
          <div className="hero-copy">
            <p className="eyebrow">Construction · Renovation · Development</p>
            <h1 id="hero-title">
              Building Strength. <span>Creating Legacy.</span>
            </h1>
            <p className="lead">
              Engineered residential builds, bespoke renovations, commercial fit-outs, civil roadworks, and exterior landscaping — built with clear scope and visible craftsmanship across Cavite, Nuvali, Batangas, and Metro Manila.
            </p>
            <div className="actions">
              <Link className="button primary" href="/contact">
                Discuss Your Project <span aria-hidden="true">↗</span>
              </Link>
              <Link className="button outline" href="/projects">
                Explore All 20 Projects
              </Link>
            </div>
            <div className="hero-disciplines" aria-label="Core disciplines">
              <span>Design & Build</span>
              <span>Renovations & Fit-Outs</span>
              <span>Civil & Industrial</span>
              <span>Landscaping</span>
            </div>
          </div>

          <div className="hero-reel-shell">
            <div
              className={`hero-reel-frame${motionActive ? '' : ' is-paused'}`}
              role="region"
              aria-roledescription="carousel"
              aria-label="Flagship Prime Stallion projects showcase"
            >
              <span className="hero-corner hero-corner-tl" aria-hidden="true" />
              <span className="hero-corner hero-corner-tr" aria-hidden="true" />
              <span className="hero-corner hero-corner-bl" aria-hidden="true" />
              <span className="hero-corner hero-corner-br" aria-hidden="true" />

              {slides.map((project, index) => {
                const isActive = index === activeIndex;
                return (
                  <div
                    key={project.slug}
                    className={`hero-slide${isActive ? ' is-active' : ''}`}
                    aria-hidden={!isActive}
                  >
                    <Image
                      src={photoPath(project.slug, project.photos[0].file)}
                      alt={project.photos[0].alt}
                      fill
                      sizes="(max-width: 960px) 100vw, 48vw"
                      preload={index === 0}
                    />
                  </div>
                );
              })}

              <div className="hero-slide-scrim" aria-hidden="true" />

              <div className="hero-slide-meta">
                <div>
                  <p className="hero-slide-kicker">
                    {String(activeIndex + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')} · {currentSlide.location}
                  </p>
                  <p className="hero-slide-title">{currentSlide.title}</p>
                </div>
                <Link className="hero-slide-link" href={`/projects/${currentSlide.slug}`}>
                  View Case Study <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </div>

            <div className="hero-reel-controls">
              <div className="hero-slide-dots" role="tablist" aria-label="Choose showcase project">
                {slides.map((project, index) => {
                  const num = String(index + 1).padStart(2, '0');
                  return (
                    <button
                      key={project.slug}
                      type="button"
                      role="tab"
                      aria-selected={index === activeIndex}
                      aria-label={`${num} — ${project.title}`}
                      className={`hero-dot${index === activeIndex ? ' is-active' : ''}`}
                      onClick={() => setActiveIndex(index)}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="hero-motion-toggle"
                aria-pressed={paused}
                onClick={() => setPaused((p) => !p)}
              >
                {paused ? '▶ Play Motion' : '❚❚ Pause Motion'}
              </button>
            </div>
          </div>
        </div>

        <div className="hero-stats-bar" aria-label="Company highlights">
          {heroStats.map((stat) => (
            <div className="hero-stat" key={stat.label}>
              <strong>{stat.value}</strong>
              <span>{stat.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
