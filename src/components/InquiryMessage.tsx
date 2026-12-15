'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/Icons';
import { serviceLanes, type ServiceLaneKey } from '@/components/Sections';
import { projects } from '@/content/projects';
import { company } from '@/content/site';

const planStatuses = [
  'Plans are ready',
  'I need design and build services',
  'I need a site visit',
] as const;

const suggestedLocations = [
  'Dasmariñas, Cavite',
  'Imus, Cavite',
  'General Trias, Cavite',
  'Tanza, Cavite',
  'Carmona, Cavite',
  'Bacoor, Cavite',
  'Silang, Cavite',
  'Nuvali, Laguna',
] as const;

export function InquiryMessage() {
  const searchParams = useSearchParams();
  const projectSlug = searchParams.get('project');
  const serviceParam = searchParams.get('service');
  const scopeParam = searchParams.get('scope')?.trim() ?? '';
  const refParam = searchParams.get('ref')?.trim() ?? '';

  const matchedProject = projectSlug ? projects.find((p) => p.slug === projectSlug) : undefined;
  const initialRef = matchedProject?.title ?? refParam;
  const initialType: ServiceLaneKey | '' = (() => {
    if (matchedProject) return matchedProject.lane;
    if (serviceLanes.some((l) => l.key === serviceParam)) return serviceParam as ServiceLaneKey;
    return '';
  })();

  const [type, setType] = useState<string>(initialType);
  const [city, setCity] = useState('');
  const [status, setStatus] = useState('');
  const [timeline, setTimeline] = useState('');
  const [notes, setNotes] = useState(matchedProject ? '' : scopeParam);
  const [refProject, setRefProject] = useState(initialRef);
  const [customText, setCustomText] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  const textRef = useRef<HTMLTextAreaElement>(null);

  const draftText = useMemo(() => {
    const lane = serviceLanes.find((l) => l.key === type);
    return [
      `Hello Prime Stallion! I’d like to discuss ${lane ? lane.name.toLowerCase() : 'a project'}${city.trim() ? ` in ${city.trim()}` : ''}.`,
      refProject ? `Reference project: ${refProject}.` : '',
      notes.trim() ? `Scope: ${notes.trim()}` : '',
      status ? `${status}.` : '',
      timeline.trim() ? `Target start: ${timeline.trim()}` : '',
      'What are the next steps?',
    ]
      .filter(Boolean)
      .join('\n');
  }, [type, city, refProject, notes, status, timeline]);

  const displayedText = customText ?? draftText;

  function updateField(fn: () => void) {
    setCustomText(null);
    setFeedback('');
    fn();
  }

  async function copyDraft() {
    let copied = false;
    try {
      await navigator.clipboard.writeText(displayedText);
      copied = true;
    } catch {
      textRef.current?.focus();
      textRef.current?.select();
    }
    setFeedback(
      copied
        ? 'Copied. Paste your message in Messenger.'
        : 'Select and copy the draft above.',
    );
  }

  return (
    <div className="split">
      <div className="fields">
        <h3>Project details</h3>

        <label htmlFor="type">
          Service
          <span className="select">
            <select
              id="type"
              value={type}
              onChange={(e) => updateField(() => setType(e.target.value))}
            >
              <option value="">Choose a service</option>
              {serviceLanes.map((lane) => (
                <option key={lane.key} value={lane.key}>
                  {lane.name}
                </option>
              ))}
            </select>
            <Icon name="down" />
          </span>
        </label>

        <label htmlFor="city">
          Location
          <input
            id="city"
            placeholder="City or municipality"
            list="locations"
            maxLength={120}
            value={city}
            onChange={(e) => updateField(() => setCity(e.target.value))}
          />
        </label>
        <datalist id="locations">
          {suggestedLocations.map((loc) => (
            <option key={loc} value={loc} />
          ))}
        </datalist>

        <div className="pair">
          <label htmlFor="status">
            Plans
            <span className="select">
              <select
                id="status"
                value={status}
                onChange={(e) => updateField(() => setStatus(e.target.value))}
              >
                <option value="">Optional</option>
                {planStatuses.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <Icon name="down" />
            </span>
          </label>

          <label htmlFor="timeline">
            Target start
            <input
              id="timeline"
              maxLength={70}
              placeholder="Month or timeframe"
              value={timeline}
              onChange={(e) => updateField(() => setTimeline(e.target.value))}
            />
          </label>
        </div>

        <label htmlFor="notes">
          Scope of work
          <textarea
            id="notes"
            rows={3}
            placeholder="Tell us what you want to build or improve."
            value={notes}
            onChange={(e) => updateField(() => setNotes(e.target.value))}
          />
        </label>

        <Link className="under" href="/services">
          Choose from our services
        </Link>
      </div>

      <div className="message">
        <h3>Messenger inquiry</h3>
        <p>Copy your draft, then paste it into Messenger.</p>

        {refProject && (
          <div id="reference">
            <button
              type="button"
              id="removeRef"
              aria-label={`Remove reference project ${refProject}`}
              onClick={() => updateField(() => setRefProject(''))}
            >
              {refProject}
              <Icon name="close" />
            </button>
          </div>
        )}

        <textarea
          id="text"
          ref={textRef}
          aria-label="Inquiry draft"
          rows={7}
          value={displayedText}
          onChange={(e) => {
            setCustomText(e.target.value);
            setFeedback('');
          }}
        />

        <div className="buttons">
          <button type="button" className="btn gold" id="copy" onClick={copyDraft}>
            <Icon name="copy" />
            Copy message
          </button>
          <a
            className="btn ghost"
            href={company.messenger}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Messenger
          </a>
        </div>

        <div role="status" id="feedback" aria-live="polite">
          {feedback}
        </div>

        <div className="qr">
          <Image
            src={company.qrCode}
            alt="Scan to open Prime Stallion on Messenger"
            width={104}
            height={104}
          />
          <span>Scan to chat on your phone</span>
        </div>
      </div>
    </div>
  );
}
