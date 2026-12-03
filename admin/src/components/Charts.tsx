import React from 'react';

const PALETTE = ['#1EA363', '#0A1F44', '#1D5FD6', '#D97706', '#0D9488', '#7C3AED'];

const LABEL_MAP: Record<string, string> = {
  walking: 'Walking',
  cycling: 'Cycling',
  public_transit: 'Public Transit',
  two_wheeler: 'Two-Wheeler',
  car: 'Car',
  poor_lighting: 'Poor Lighting',
  traffic_congestion: 'Traffic Congestion',
  unsafe_road: 'Unsafe Road',
  notification_pending: 'Notification Pending',
  notification_sent: 'Notification Sent',
};

function formatKey(key: string): string {
  if (LABEL_MAP[key]) return LABEL_MAP[key];
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

interface DonutChartProps {
  title: string;
  subtitle: string;
  data?: Record<string, number>;
  emptyText: string;
}

export function DonutBreakdownCard({ title, subtitle, data, emptyText }: DonutChartProps) {
  const entries = Object.entries(data || {}).filter(([, val]) => Number(val) > 0);
  const total = entries.reduce((sum, [, val]) => sum + Number(val), 0);

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h3 className="card-title">{title}</h3>
          <p className="card-subtitle">{subtitle}</p>
        </div>
        <span className="badge badge-neutral tabular">{total} total</span>
      </div>

      {total === 0 ? (
        <div className="empty-state" style={{ padding: '24px 12px' }}>
          {emptyText}
        </div>
      ) : (
        <div className="donut-layout">
          <svg width="118" height="118" viewBox="0 0 118 118" aria-label={title}>
            <circle
              cx="59"
              cy="59"
              r={radius}
              fill="none"
              stroke="#EAF0ED"
              strokeWidth="16"
            />
            {entries.map(([key, val], idx) => {
              const frac = Number(val) / total;
              const segLen = frac * circumference;
              const dashOffset = -offsetAcc;
              offsetAcc += segLen;
              return (
                <circle
                  key={key}
                  cx="59"
                  cy="59"
                  r={radius}
                  fill="none"
                  stroke={PALETTE[idx % PALETTE.length]}
                  strokeWidth="16"
                  strokeDasharray={`${segLen} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 59 59)"
                />
              );
            })}
            <text
              x="59"
              y="56"
              textAnchor="middle"
              fontSize="20"
              fontWeight="800"
              fill="#0A1F44"
            >
              {total}
            </text>
            <text
              x="59"
              y="72"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#76857F"
            >
              TRIPS
            </text>
          </svg>

          <div className="legend-list">
            {entries.map(([key, val], idx) => {
              const pct = Math.round((Number(val) / total) * 100);
              return (
                <div className="legend-row" key={key}>
                  <span className="legend-left">
                    <span
                      className="legend-dot"
                      style={{ background: PALETTE[idx % PALETTE.length] }}
                    />
                    {formatKey(key)}
                  </span>
                  <strong className="tabular">
                    {val} ({pct}%)
                  </strong>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

interface BarBreakdownProps {
  title: string;
  subtitle: string;
  data?: Record<string, number>;
  emptyText: string;
  accentColor?: string;
}

export function BarBreakdownCard({
  title,
  subtitle,
  data,
  emptyText,
  accentColor = '#1EA363',
}: BarBreakdownProps) {
  const entries = Object.entries(data || {}).sort((a, b) => Number(b[1]) - Number(a[1]));
  const total = entries.reduce((sum, [, val]) => sum + Number(val), 0);

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h3 className="card-title">{title}</h3>
          <p className="card-subtitle">{subtitle}</p>
        </div>
        <span className="badge badge-neutral tabular">{total} logged</span>
      </div>

      {entries.length === 0 ? (
        <div className="empty-state" style={{ padding: '24px 12px' }}>
          {emptyText}
        </div>
      ) : (
        <div className="bar-list">
          {entries.map(([key, val], idx) => {
            const pct = total > 0 ? Math.round((Number(val) / total) * 100) : 0;
            return (
              <div key={key}>
                <div className="bar-row-head">
                  <span>{formatKey(key)}</span>
                  <span className="tabular" style={{ color: '#52635C' }}>
                    {val} ({pct}%)
                  </span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${Math.max(pct, 4)}%`,
                      background: idx === 0 ? accentColor : PALETTE[(idx + 1) % PALETTE.length],
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
