'use client';

import { useState } from 'react';
import {
  formatPhp,
  formatPhpCompact,
  type DailyForecastResult,
} from '@/domain/cashflow';
import styles from './cashflow.module.css';

export function DailyForecastChart({
  forecast7,
  forecast30,
  forecast60,
}: {
  forecast7: DailyForecastResult;
  forecast30: DailyForecastResult;
  forecast60: DailyForecastResult;
}) {
  const [horizon, setHorizon] = useState<'7' | '30' | '60'>('7');
  const activeForecast =
    horizon === '7' ? forecast7 : horizon === '30' ? forecast30 : forecast60;

  const [selectedIdx, setSelectedIdx] = useState<number>(0);

  // Sample points cleanly for 30d/60d so the line chart stays crisp while showing every day in 7d
  const points =
    horizon === '7'
      ? activeForecast.days
      : activeForecast.days.filter(
          (d, idx) =>
            idx === 0 ||
            idx === activeForecast.days.length - 1 ||
            d.events.length > 0 ||
            idx % (horizon === '30' ? 5 : 10) === 0,
        );

  const safeIdx = Math.min(selectedIdx, Math.max(0, points.length - 1));
  const selectedDay = points[safeIdx] ?? points[0];

  const vals = points.map((p) => p.closingCents);
  const rawMax = Math.max(0, ...vals, 10_000_00);
  const rawMin = Math.min(0, ...vals);
  const span = Math.max(10_000_00, rawMax - rawMin);
  const padVal = span * 0.16;
  const maxVal = rawMax + padVal;
  const minVal = rawMin - padVal;

  const width = 620;
  const height = 228;
  const padLeft = 28;
  const padRight = 28;
  const padTop = 30;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xOf = (idx: number) =>
    points.length <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (points.length - 1)) * plotW;
  const yOf = (cents: number) =>
    padTop + ((maxVal - cents) / Math.max(1, maxVal - minVal)) * plotH;

  const zeroY = yOf(0);
  const sevenLabel = `${forecast7.days[0]?.shortDate ?? ''}–${forecast7.days[forecast7.days.length - 1]?.shortDate ?? ''}`;

  return (
    <div style={{ display: 'grid', gap: '12px' }}>
      <div className={styles.panelHead}>
        <h2>Daily cash forecast</h2>
        <div className={styles.pillGroup} role="group" aria-label="Forecast horizon">
          <button
            type="button"
            className={`${styles.pillBtn} ${horizon === '7' ? styles.pillBtnActive : ''}`}
            onClick={() => {
              setHorizon('7');
              setSelectedIdx(0);
            }}
          >
            {sevenLabel}
          </button>
          <button
            type="button"
            className={`${styles.pillBtn} ${horizon === '30' ? styles.pillBtnActive : ''}`}
            onClick={() => {
              setHorizon('30');
              setSelectedIdx(0);
            }}
          >
            30d
          </button>
          <button
            type="button"
            className={`${styles.pillBtn} ${horizon === '60' ? styles.pillBtnActive : ''}`}
            onClick={() => {
              setHorizon('60');
              setSelectedIdx(0);
            }}
          >
            60d
          </button>
        </div>
      </div>

      <div className={styles.chartWrap}>
        <svg
          className={styles.chartSvg}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Daily projected cash balance from ${activeForecast.startDate} to ${activeForecast.endDate}`}
        >
          {/* Zero baseline */}
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={zeroY}
            y2={zeroY}
            stroke="#c8c6bd"
            strokeWidth="1.2"
          />
          <text x={padLeft - 8} y={zeroY + 4} textAnchor="end" fontSize="11" fill="#61615c">
            0
          </text>

          {/* Subtle horizontal guide lines */}
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={padTop}
            y2={padTop}
            stroke="#f0eee7"
            strokeWidth="1"
          />

          {/* Line segments colored green above zero and crimson when dipping negative */}
          {points.map((pt, idx) => {
            if (idx === 0) return null;
            const prev = points[idx - 1];
            const isDip = prev.closingCents < 0 || pt.closingCents < 0;
            return (
              <line
                key={`${prev.date}-${pt.date}`}
                x1={xOf(idx - 1)}
                y1={yOf(prev.closingCents)}
                x2={xOf(idx)}
                y2={yOf(pt.closingCents)}
                stroke={isDip ? '#b42318' : '#146c43'}
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            );
          })}

          {/* Interactive data dots and crisp compact PHP labels */}
          {points.map((pt, idx) => {
            const cx = xOf(idx);
            const cy = yOf(pt.closingCents);
            const isNeg = pt.closingCents < 0;
            const isFirstShortfall = activeForecast.firstShortfallDay?.date === pt.date;
            const showValueLabel =
              horizon === '7'
                ? idx === 0 ||
                  idx === points.length - 1 ||
                  pt.events.length > 0 ||
                  isFirstShortfall
                : idx === 0 || idx === points.length - 1 || idx === safeIdx || isFirstShortfall;
            const labelY = isNeg ? cy + 18 : cy - 12;

            return (
              <g
                key={pt.date}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedIdx(idx)}
                onMouseEnter={() => setSelectedIdx(idx)}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={idx === safeIdx ? 6 : 4.5}
                  fill={isNeg ? '#b42318' : '#146c43'}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                {showValueLabel && (
                  <text
                    x={cx}
                    y={labelY}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight="700"
                    fill={isNeg ? '#b42318' : '#146c43'}
                  >
                    {formatPhpCompact(pt.closingCents)}
                  </text>
                )}
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isFirstShortfall || idx === safeIdx ? '700' : '400'}
                  fill={isFirstShortfall ? '#b42318' : '#61615c'}
                >
                  {horizon === '7' ? pt.label : pt.shortDate}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {selectedDay && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            padding: '10px 14px',
            borderRadius: '8px',
            background: '#f7f6f2',
            fontSize: '0.84rem',
          }}
        >
          <span>
            <strong>{selectedDay.label}</strong> ({selectedDay.date})
          </span>
          <span>
            Closing:{' '}
            <strong className={selectedDay.closingCents < 0 ? styles.negative : styles.positive}>
              {formatPhp(selectedDay.closingCents)}
            </strong>
          </span>
          <span>
            {selectedDay.events.length === 0
              ? 'No scheduled movements'
              : selectedDay.events
                  .map(
                    (ev) =>
                      `${ev.direction === 'inflow' ? '+' : '−'}${formatPhpCompact(ev.amountCents)} ${ev.title}`,
                  )
                  .join(' · ')}
          </span>
        </div>
      )}
    </div>
  );
}
