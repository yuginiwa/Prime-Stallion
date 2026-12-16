'use client';

import { useState } from 'react';
import { formatPhp, formatPhpCompact, type MonthlyCashPoint } from '@/domain/cashflow';
import styles from './cashflow.module.css';

export function CashflowChart({ series }: { series: MonthlyCashPoint[] }) {
  const [activeIndex, setActiveIndex] = useState<number>(Math.max(0, series.length - 3));

  const maxVal = Math.max(
    100_000,
    ...series.flatMap((pt) => [pt.inflowCents, pt.outflowCents]),
  );

  const width = 680;
  const height = 240;
  const padLeft = 64;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const groupW = plotW / Math.max(1, series.length);
  const barW = Math.min(24, groupW * 0.32);

  const yScale = (cents: number) => padTop + plotH - (cents / maxVal) * plotH;
  const active = series[activeIndex] ?? series[0];

  return (
    <div style={{ display: 'grid', gap: '12px' }}>
      <div className={styles.legend}>
        <span className={styles.legendItem}>
          <span className={styles.swatch} style={{ background: '#146c43' }} />
          Cleared Inflow
        </span>
        <span className={styles.legendItem}>
          <span className={styles.swatch} style={{ background: '#b42318' }} />
          Cleared Outflow
        </span>
        <span className={styles.legendItem}>
          <span
            className={styles.swatch}
            style={{ background: 'rgba(223, 189, 119, 0.55)', border: '1px dashed #8a641b' }}
          />
          Forecast (Pending Billings / PDCs)
        </span>
      </div>

      <div className={styles.chartWrap}>
        <svg
          className={styles.chartSvg}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Monthly cash inflow and outflow trend with 60-day forecast"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const val = Math.round(maxVal * ratio);
            const y = yScale(val);
            return (
              <g key={ratio}>
                <line x1={padLeft} x2={width - padRight} y1={y} y2={y} stroke="#ebe9e1" strokeWidth="1" />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#61615c"
                >
                  {formatPhpCompact(val)}
                </text>
              </g>
            );
          })}

          {series.map((pt, i) => {
            const cx = padLeft + groupW * i + groupW / 2;
            const inH = (pt.inflowCents / maxVal) * plotH;
            const outH = (pt.outflowCents / maxVal) * plotH;
            const isSelected = i === activeIndex;

            return (
              <g
                key={pt.monthKey}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => setActiveIndex(i)}
              >
                {pt.isForecast && (
                  <rect
                    x={padLeft + groupW * i + 2}
                    y={padTop}
                    width={groupW - 4}
                    height={plotH}
                    fill="rgba(223, 189, 119, 0.1)"
                    rx="3"
                  />
                )}
                {isSelected && (
                  <rect
                    x={padLeft + groupW * i + 2}
                    y={padTop}
                    width={groupW - 4}
                    height={plotH}
                    fill="rgba(17, 18, 16, 0.04)"
                    rx="3"
                  />
                )}
                <rect
                  x={cx - barW - 2}
                  y={padTop + plotH - inH}
                  width={barW}
                  height={Math.max(2, inH)}
                  rx="2"
                  fill={pt.isForecast ? 'rgba(20, 108, 67, 0.42)' : '#146c43'}
                  stroke={pt.isForecast ? '#146c43' : 'none'}
                  strokeDasharray={pt.isForecast ? '3 2' : undefined}
                />
                <rect
                  x={cx + 2}
                  y={padTop + plotH - outH}
                  width={barW}
                  height={Math.max(2, outH)}
                  rx="2"
                  fill={pt.isForecast ? 'rgba(180, 35, 24, 0.4)' : '#b42318'}
                  stroke={pt.isForecast ? '#b42318' : 'none'}
                  strokeDasharray={pt.isForecast ? '3 2' : undefined}
                />
                <text
                  x={cx}
                  y={height - 14}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isSelected ? '700' : '400'}
                  fill={isSelected ? '#111210' : '#61615c'}
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {active && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            padding: '10px 14px',
            background: '#f7f6f2',
            borderRadius: '4px',
            fontSize: '0.86rem',
          }}
        >
          <strong>
            {active.label} {active.isForecast ? '(Scheduled Forecast)' : '(Actual Cleared)'}
          </strong>
          <span>
            Inflow: <strong className={styles.positive}>{formatPhp(active.inflowCents)}</strong>
          </span>
          <span>
            Outflow: <strong className={styles.negative}>{formatPhp(active.outflowCents)}</strong>
          </span>
          <span>
            Net:{' '}
            <strong className={active.netCents >= 0 ? styles.positive : styles.negative}>
              {formatPhp(active.netCents, { signed: true })}
            </strong>
          </span>
        </div>
      )}
    </div>
  );
}
