'use client';

import Link from 'next/link';
import { useState } from 'react';
import { capabilities } from '@/content/profile';

export function ScopeSelector() {
  const [selected, setSelected] = useState<string[]>([]);

  function toggleItem(item: string) {
    setSelected((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  }

  // Pick a sensible default service lane based on selected capabilities
  const inferredService = (() => {
    if (selected.length === 0) return '';
    const first = capabilities.find((group) =>
      group.items.some((item) => selected.includes(item)),
    );
    return first?.serviceId ?? '';
  })();

  const params = new URLSearchParams();
  if (inferredService) params.set('service', inferredService);
  if (selected.length > 0) params.set('scope', selected.join(', '));
  const briefHref = params.toString() ? `/contact?${params.toString()}` : '/contact';

  return (
    <div>
      <div className="capabilities-grid">
        {capabilities.map((group) => (
          <div className="capability-group" key={group.id} id={group.id}>
            <div className="capability-head">
              <h3>{group.title}</h3>
              <span className="capability-num">{group.number}</span>
            </div>
            <p style={{ color: 'var(--paper-muted)', fontSize: '0.92rem' }}>{group.summary}</p>
            <div className="capability-chips" role="group" aria-label={`Select ${group.title}`}>
              {group.items.map((item) => {
                const isSelected = selected.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={isSelected}
                    className={`scope-chip${isSelected ? ' is-selected' : ''}`}
                    onClick={() => toggleItem(item)}
                  >
                    <span aria-hidden="true">{isSelected ? '✓' : '+'}</span>
                    <span>{item}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="scope-tray" role="region" aria-label="Selected scope summary">
        <div>
          <strong className="mono" style={{ color: 'var(--gold-bright)', fontSize: '0.82rem' }}>
            {selected.length === 0
              ? 'OPTIONAL: TAP SERVICES ABOVE TO BUILD YOUR BRIEF'
              : `${selected.length} ${selected.length === 1 ? 'SERVICE' : 'SERVICES'} SELECTED`}
          </strong>
          <p>
            {selected.length === 0
              ? 'Select any combination of construction, interior, landscaping, or specialized works to pre-fill your Messenger inquiry.'
              : selected.join(' · ')}
          </p>
        </div>
        <div className="actions" style={{ marginTop: 0 }}>
          {selected.length > 0 && (
            <button
              type="button"
              className="button outline"
              onClick={() => setSelected([])}
            >
              Clear
            </button>
          )}
          <Link className="button primary" href={briefHref}>
            {selected.length > 0 ? 'Continue with Selected Scope ↗' : 'Discuss Your Scope ↗'}
          </Link>
        </div>
      </div>
    </div>
  );
}
