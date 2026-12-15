'use client';

import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ProjectCard } from '@/components/Sections';
import {
  projectCategories,
  projects,
  type Project,
  type ProjectCategory,
} from '@/content/projects';

type FilterId = 'all' | ProjectCategory;

const validCategories = new Set<string>(projectCategories.map((c) => c.id));

export function PortfolioBrowser({
  items = projects,
  showSearch = true,
  limit,
  syncQuery = false,
}: {
  items?: Project[];
  showSearch?: boolean;
  limit?: number;
  syncQuery?: boolean;
}) {
  const searchParams = useSearchParams();
  const initialParam = syncQuery ? searchParams.get('category') : null;
  const initialCategory: FilterId =
    initialParam && validCategories.has(initialParam) ? (initialParam as FilterId) : 'all';

  const [category, setCategory] = useState<FilterId>(initialCategory);
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: items.length };
    for (const item of items) {
      map[item.category] = (map[item.category] ?? 0) + 1;
    }
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((project) => {
      if (category !== 'all' && project.category !== category) return false;
      if (!q) return true;
      return (
        project.title.toLowerCase().includes(q) ||
        project.location.toLowerCase().includes(q) ||
        project.province.toLowerCase().includes(q) ||
        project.year.toLowerCase().includes(q) ||
        project.summary.toLowerCase().includes(q) ||
        project.scope.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [items, category, query]);

  const visible = limit ? filtered.slice(0, limit) : filtered;

  return (
    <div>
      <div className="filter-bar">
        <div className="filter-pills" role="group" aria-label="Filter projects by category">
          {projectCategories.map((cat) => {
            const count = counts[cat.id] ?? 0;
            if (cat.id !== 'all' && count === 0) return null;
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                className={`filter-pill${active ? ' is-active' : ''}`}
                onClick={() => setCategory(cat.id)}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>
        {showSearch && (
          <label>
            <span className="skip-link">Search projects</span>
            <input
              type="search"
              className="portfolio-search"
              placeholder="Search city, project, or work..."
              aria-label="Search projects by name, location, or scope"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        )}
      </div>

      <p className="portfolio-count" role="status" aria-live="polite">
        Showing {visible.length} of {filtered.length} matching {filtered.length === 1 ? 'project' : 'projects'}
      </p>

      {visible.length > 0 ? (
        <div className="project-grid">
          {visible.map((project) => (
            <ProjectCard key={project.slug} project={project} />
          ))}
        </div>
      ) : (
        <div className="coverage-bar">
          <p>No projects match “{query}” in this category.</p>
          <button
            type="button"
            className="button outline"
            onClick={() => {
              setCategory('all');
              setQuery('');
            }}
          >
            Reset Filters
          </button>
        </div>
      )}
    </div>
  );
}
