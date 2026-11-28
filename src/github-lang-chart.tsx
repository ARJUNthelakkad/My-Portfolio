import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface LanguageStat {
  name: string;
  bytes: number;
  percent: number;
  repos: number;
}

const BAR_PALETTE = [
  '#ff7a45',
  '#7f9dff',
  '#ffb38d',
  '#b8c4e8',
  '#d48a6a',
  '#8b92a8',
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatPercent(percent: number, bytes: number): string {
  if (bytes > 0 && percent < 0.1) return '<0.1%';
  return `${percent.toFixed(1)}%`;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: LanguageStat }>;
}

function LanguageTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="gh-chart-tooltip">
      <div className="gh-chart-tooltip-head">
        <span className="gh-chart-tooltip-name">{item.name}</span>
        <span className="gh-chart-tooltip-pct">{formatPercent(item.percent, item.bytes)}</span>
      </div>
      <div className="gh-chart-tooltip-meta">
        <span>{formatBytes(item.bytes)}</span>
        <span aria-hidden="true">·</span>
        <span>
          {item.repos} {item.repos === 1 ? 'repository' : 'repositories'}
        </span>
      </div>
    </div>
  );
}

interface LanguageBarChartProps {
  languages: LanguageStat[];
  reduceMotion: boolean;
}

function LanguageBarChart({ languages, reduceMotion }: LanguageBarChartProps) {
  if (!languages || languages.length === 0) {
    return (
      <p className="github-empty">No language breakdown available for public repositories.</p>
    );
  }

  const chartHeight = Math.max(128, languages.length * 38 + 20);
  const maxPercent = Math.max(...languages.map((item) => item.percent), 10);
  const domainMax = Math.min(100, Math.ceil(maxPercent / 10) * 10 + 12);

  return (
    <div className="gh-chart-frame" style={{ height: `${chartHeight}px` }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={languages}
          layout="vertical"
          margin={{ top: 4, right: 58, left: 4, bottom: 4 }}
          barCategoryGap="28%"
        >
          <CartesianGrid
            horizontal={false}
            stroke="rgba(255, 255, 255, 0.06)"
            strokeDasharray="3 3"
          />
          <XAxis
            type="number"
            domain={[0, domainMax]}
            hide
          />
          <YAxis
            type="category"
            dataKey="name"
            width={92}
            axisLine={false}
            tickLine={false}
            tick={{
              fill: '#f5f1ea',
              fontSize: 12,
              fontFamily: "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace",
            }}
          />
          <Tooltip
            content={<LanguageTooltip />}
            cursor={{ fill: 'rgba(255, 255, 255, 0.035)' }}
          />
          <Bar
            dataKey="percent"
            radius={[0, 5, 5, 0]}
            barSize={14}
            minPointSize={4}
            isAnimationActive={!reduceMotion}
            animationDuration={420}
          >
            {languages.map((entry, index) => (
              <Cell
                key={entry.name}
                fill={BAR_PALETTE[index % BAR_PALETTE.length]}
              />
            ))}
            <LabelList
              dataKey="percent"
              position="right"
              offset={10}
              formatter={(value: unknown) => {
                const n = Number(value ?? 0);
                return n > 0 && n < 0.1 ? '<0.1%' : n === 0 ? '<0.1%' : `${n.toFixed(1)}%`;
              }}
              style={{
                fill: '#a29d95',
                fontSize: 11,
                fontFamily: "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace",
              }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const roots = new WeakMap<HTMLElement, Root>();

export function renderLanguageChart(container: HTMLElement, languages: LanguageStat[]): void {
  if (!container) return;
  let root = roots.get(container);
  if (!root) {
    container.textContent = '';
    root = createRoot(container);
    roots.set(container, root);
  }
  const reduceMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  root.render(
    <React.StrictMode>
      <LanguageBarChart languages={languages} reduceMotion={reduceMotion} />
    </React.StrictMode>,
  );
}
