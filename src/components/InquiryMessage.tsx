'use client';

import { useSearchParams } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { serviceLocations } from '@/content/profile';
import { company, services, type ServiceId } from '@/content/site';

const planOptions = [
  'Plans are ready',
  'Need Design & Build plans',
  'For renovation / site ocular',
] as const;

export function InquiryMessage() {
  const searchParams = useSearchParams();
  const initialParam = searchParams.get('service');
  const initialRef = searchParams.get('ref')?.trim() ?? '';
  const initialScope = searchParams.get('scope')?.trim() ?? '';

  const matchedService = services.find(({ id }) => id === initialParam)?.id ?? '';

  const [selectedService, setSelectedService] = useState<ServiceId | ''>(matchedService);
  const [location, setLocation] = useState('');
  const [planStatus, setPlanStatus] = useState<string>('');
  const [targetStart, setTargetStart] = useState('');
  const [notes, setNotes] = useState(initialScope);
  const [customDraft, setCustomDraft] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  const field = useRef<HTMLTextAreaElement>(null);

  const generatedMessage = useMemo(() => {
    const service = services.find(({ id }) => id === selectedService);
    const laneLabel = service
      ? service.name.toUpperCase()
      : 'BUILD, RENOVATE, DEVELOP, or LANDSCAPE';
    const place = location.trim() || '[City or municipality]';
    const baseDetails = notes.trim()
      ? `Scope: ${notes.trim()}.`
      : service?.inquiry ?? 'We’re planning [a short description of the work].';
    const refSegment = initialRef ? ` Reference project: ${initialRef}.` : '';
    const planSegment = planStatus ? ` Status: ${planStatus}.` : '';
    const startSegment = targetStart.trim()
      ? ` Target start: ${targetStart.trim()}.`
      : ' Our target start is [month, if known].';

    return `${laneLabel} — ${place}. ${baseDetails}${refSegment}${planSegment}${startSegment}`;
  }, [selectedService, location, notes, initialRef, planStatus, targetStart]);

  const message = customDraft ?? generatedMessage;

  function resetCustom(updater: () => void) {
    setCustomDraft(null);
    updater();
  }

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message);
      setFeedback('Message copied. Paste it directly into Messenger.');
    } catch {
      field.current?.focus();
      field.current?.select();
      setFeedback('Message selected. Use your device’s copy command.');
    }
  }

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <div className="brief-group">
        <span className="brief-label">1. Select Service Lane</span>
        <div className="brief-chips" role="group" aria-label="Choose service lane">
          {services.map((service) => {
            const active = selectedService === service.id;
            return (
              <button
                key={service.id}
                type="button"
                aria-pressed={active}
                className={`brief-chip${active ? ' is-active' : ''}`}
                onClick={() =>
                  resetCustom(() => setSelectedService(active ? '' : service.id))
                }
              >
                {service.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="brief-group">
        <label className="brief-label" htmlFor="brief-location">
          2. Project Location
        </label>
        <div className="brief-chips" role="group" aria-label="Quick select location">
          {serviceLocations.slice(0, 8).map((loc) => {
            const active = location === loc;
            return (
              <button
                key={loc}
                type="button"
                aria-pressed={active}
                className={`brief-chip${active ? ' is-active' : ''}`}
                onClick={() => resetCustom(() => setLocation(active ? '' : loc))}
              >
                {loc}
              </button>
            );
          })}
        </div>
        <input
          id="brief-location"
          type="text"
          className="brief-input"
          placeholder="Or type your city, subdivision, or municipality..."
          value={location}
          onChange={(e) => resetCustom(() => setLocation(e.target.value))}
        />
      </div>

      <div className="brief-group">
        <span className="brief-label">3. Plans & Readiness (Optional)</span>
        <div className="brief-chips" role="group" aria-label="Plans readiness">
          {planOptions.map((option) => {
            const active = planStatus === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                className={`brief-chip${active ? ' is-active' : ''}`}
                onClick={() => resetCustom(() => setPlanStatus(active ? '' : option))}
              >
                {option}
              </button>
            );
          })}
        </div>
      </div>

      <div className="brief-group">
        <label className="brief-label" htmlFor="brief-notes">
          4. Work Scope & Approximate Timeline (Optional)
        </label>
        <input
          id="brief-notes"
          type="text"
          className="brief-input"
          placeholder="e.g., 2-storey home build, kitchen cabinets, gate & carport..."
          value={notes}
          onChange={(e) => resetCustom(() => setNotes(e.target.value))}
        />
        <input
          type="text"
          aria-label="Target start month or timeline"
          className="brief-input"
          placeholder="Target start (e.g., Next month, Q2 2026)"
          value={targetStart}
          onChange={(e) => resetCustom(() => setTargetStart(e.target.value))}
        />
      </div>

      <div className="brief-group">
        <label className="brief-label" htmlFor="inquiry-template">
          Message template
        </label>
        <textarea
          id="inquiry-template"
          ref={field}
          className="brief-textarea"
          value={message}
          onChange={(e) => setCustomDraft(e.target.value)}
          rows={4}
        />
      </div>

      <div className="brief-actions">
        <button className="button outline" type="button" onClick={copyMessage}>
          Copy Message
        </button>
        <a
          className="button primary"
          href={company.messenger}
          target="_blank"
          rel="noreferrer"
        >
          Open Messenger <span aria-hidden="true">↗</span>
        </a>
      </div>

      <p role="status" className="feedback" aria-live="polite">
        {feedback}
      </p>
    </div>
  );
}
