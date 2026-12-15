'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/Icons';
import { serviceLanes, type ServiceLaneKey } from '@/components/Sections';

const scopeGroups = [
  {
    name: 'Construction',
    items: [
      'Gates and Fence Installation',
      'Tile and Kitchen Works',
      'Wall Bricks and Pavers Installation',
      'Roofing Works',
      'Residential Unit Construction',
      'Road Pavements',
      'Curbs and Gutters Construction',
      'Retaining Wall Installation',
      'M.E.P Works',
      'Drainage System',
      'Design & Build',
      'Civil Works',
      'Renovation',
    ],
  },
  {
    name: 'Interior works',
    items: [
      'Fit-out Works',
      'Woodworks',
      'Bespoke Joinery',
      'Cladding & Panelling',
      'Flooring & Walls',
      'False Ceiling Installation',
      'Painting Services',
      'Gypsum Works',
      'Cabinet Design & Fabrication',
    ],
  },
  {
    name: 'Exterior & landscaping',
    items: [
      'Grotto Construction',
      'Waterfalls Installation',
      'Wall/Rustic Design',
      'Rock Garden Creation',
      'Vertical Garden Setup',
      'Floor Design for Landscapes',
      'Bamboo Fence Installation',
      'Grass Planting',
    ],
  },
  {
    name: 'Specialized works',
    items: ['Glass, Aluminum & Steel Works', 'Lighting Installation'],
  },
] as const;

const allOptions: string[] = scopeGroups.flatMap((g) => [...g.items]);

const laneToOpenGroup: Record<ServiceLaneKey, number> = {
  build: 0,
  renovate: 1,
  develop: 0,
  landscape: 2,
};

export function ScopeSelector() {
  const searchParams = useSearchParams();
  const laneParam = searchParams.get('lane') as ServiceLaneKey | null;
  const validLane = serviceLanes.some((l) => l.key === laneParam) ? laneParam : null;
  const defaultOpenIndex = validLane ? laneToOpenGroup[validLane] : 0;

  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    if (validLane) {
      document.getElementById('scope')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [validLane]);

  function toggle(item: string, checked: boolean) {
    setSelected((prev) =>
      checked ? (prev.includes(item) ? prev : [...prev, item]) : prev.filter((x) => x !== item),
    );
  }

  function inferLane(): string {
    if (validLane) return validLane;
    if (selected.length === 0) return '';
    const pos = allOptions.indexOf(selected[0]);
    if (pos < 0) return '';
    if (pos >= 22) return 'landscape';
    if (pos >= 13 || [1, 3, 12].includes(pos)) return 'renovate';
    if ([5, 6, 7, 9, 11].includes(pos)) return 'develop';
    return 'build';
  }

  const params = new URLSearchParams();
  const inferred = inferLane();
  if (inferred) params.set('service', inferred);
  if (selected.length > 0) params.set('scope', selected.join(', '));
  const continueHref = params.toString() ? `/contact?${params.toString()}` : '/contact';

  return (
    <section className="muted" id="scope" aria-labelledby="scope-heading">
      <div className="wrap section split">
        <div>
          <h2 id="scope-heading">Build your scope</h2>
          <p>Select the work you need for your inquiry.</p>
        </div>
        <div>
          {scopeGroups.map((group, idx) => (
            <details key={group.name} open={idx === defaultOpenIndex}>
              <summary>
                {group.name}
                <Icon name="plus" />
              </summary>
              <div className="choices">
                {group.items.map((item) => (
                  <label key={item}>
                    <input
                      type="checkbox"
                      value={item}
                      checked={selected.includes(item)}
                      onChange={(e) => toggle(item, e.target.checked)}
                    />
                    {item}
                  </label>
                ))}
              </div>
            </details>
          ))}

          <div className="row summary">
            <div>
              <span id="count" aria-live="polite">
                {selected.length} selected
              </span>{' '}
              <button
                type="button"
                className="under"
                id="clear"
                hidden={selected.length === 0}
                onClick={() => setSelected([])}
              >
                Clear
              </button>
            </div>
            <Link className="btn black" href={continueHref}>
              Continue to inquiry
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
