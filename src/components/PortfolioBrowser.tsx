'use client';

import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Icon } from '@/components/Icons';
import { ProjectCard } from '@/components/Sections';
import { projects, type Project } from '@/content/projects';

const filterTypes = ['All', 'Build', 'Renovation', 'Commercial', 'Civil', 'Ongoing'] as const;
type FilterType = (typeof filterTypes)[number];

function mapCategory(project: Project): FilterType {
  if (project.category === 'build') return 'Build';
  if (project.category === 'renovate') return 'Renovation';
  if (project.category === 'commercial') return 'Commercial';
  if (project.category === 'develop') return 'Civil';
  return 'Ongoing';
}

const queryMap: Record<string, FilterType> = {
  all: 'All',
  build: 'Build',
  renovate: 'Renovation',
  renovation: 'Renovation',
  commercial: 'Commercial',
  develop: 'Civil',
  civil: 'Civil',
  ongoing: 'Ongoing',
};

export function PortfolioBrowser({ items = projects }: { items?: Project[] }) {
  const searchParams = useSearchParams();
  const initialParam = searchParams.get('category')?.toLowerCase() ?? '';
  const initialFilter: FilterType = queryMap[initialParam] ?? 'All';

  const [filter, setFilter] = useState<FilterType>(initialFilter);
  const [query, setQuery] = useState('');

  const result = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((p) => {
      if (filter !== 'All' && mapCategory(p) !== filter) return false;
      if (!q) return true;
      const haystack = [
        p.title,
        p.location,
        p.categoryLabel,
        p.description,
        p.summary,
        p.year,
        ...p.photos.map((photo) => photo.alt),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, filter, query]);

  return (
    <>
      <div className="toolbar">
        <div className="tabs" role="group" aria-label="Filter projects by category">
          {filterTypes.map((tab) => (
            <button
              key={tab}
              type="button"
              aria-pressed={filter === tab}
              onClick={() => setFilter(tab)}
            >
              {tab}
            </button>
          ))}
        </div>

        <label className="search">
          <Icon name="search" />
          <input
            type="search"
            aria-label="Search projects"
            placeholder="Search projects"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      <div id="matches" role="status" aria-live="polite">
        {result.length} project{result.length === 1 ? '' : 's'}
      </div>

      <div className="grid" id="cards">
        {result.length > 0 ? (
          result.map((project) => <ProjectCard key={project.slug} project={project} />)
        ) : (
          <div className="empty">
            <h3>No matching projects</h3>
            <button
              type="button"
              className="under"
              onClick={() => {
                setFilter('All');
                setQuery('');
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
    </>
  );
}
