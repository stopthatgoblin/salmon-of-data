'use client';
import { useRef, useState } from 'react';
import { ChartDownload } from '@/components/chart-download';
import { ChartLicence } from '@/components/chart-licence';

import { buildChartData, scenarioAt } from '@/lib/ai-chart-data';

import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  ReferenceArea,
} from 'recharts';
import observedSnapshot from '@/data/ai/dashboard.json';
import frozenSnapshot from '@/public/data/ai/frozen-metrics-v1.json';
import { niceScale } from '@/lib/axis';
import { aiMetricCopy } from '@/components/tracker-copy';
const snapshot = {
  ...observedSnapshot,
  horizon: frozenSnapshot.horizon,
  metrics: observedSnapshot.metrics.map((m) => {
    const original = frozenSnapshot.metrics.find((f) => f.id === m.id)!;
    return { ...m, anchor: original.anchor, endpoints: original.endpoints };
  }),
};
import sources from '@/data/ai/source-manifest.json';

type Metric = (typeof snapshot.metrics)[number];
const colours = [
  'var(--scenario-low)',
  'var(--scenario-medium)',
  'var(--scenario-high)',
];
const monthNames = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const dateLabel = (d: string) =>
  `${monthNames[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const fmt = (v: number, m: Metric) =>
  `${v.toFixed(1)}${m.format === 'percent' ? '%' : ''}`;
function MetricView({ m }: { m: Metric }) {
  const chartRef = useRef<HTMLElement>(null);
  const last = m.data.at(-1)!;
  const anchor = m.anchor;
  const copy = aiMetricCopy[m.id];
  const names = copy.scenarios!;
  const records = buildChartData(m, snapshot.horizon);
  const scale = niceScale(
    records
      .flatMap((r) => [r.observed, r.s0, r.s1, r.s2])
      .filter((v): v is number => typeof v === 'number'),
    m.id === 'canada-vacancies' ? 0.1 : 1,
  );
  const years = Array.from(
    { length: 2030 - Number(m.data[0].date.slice(0, 4)) },
    (_, i) => Date.UTC(Number(m.data[0].date.slice(0, 4)) + i, 0, 1),
  );
  const endpoint = scenarioAt(
    m,
    Date.parse(snapshot.horizon),
    snapshot.horizon,
  );
  const periodLabel = (d: string) =>
    m.period === 'quarter'
      ? `Q${Math.ceil(Number(d.slice(5, 7)) / 3)} ${d.slice(0, 4)}`
      : m.period === 'day'
        ? `${Number(d.slice(8, 10))} ${dateLabel(d)}`
        : dateLabel(d);
  return (
    <>
      <div className="metric-intro">
        <div>
          <p className="eyebrow">{m.country}</p>
          <h2>{m.title}</h2>
          <p>{copy.definition}</p>
          <p className="metric-reading">{copy.reading}</p>
        </div>
        <div className="metric-latest">
          <span>Latest reading</span>
          <strong>
            {fmt(last.value, m)}
            {m.format === 'pp' && <small>percentage points</small>}
          </strong>
          <span>{periodLabel(last.date)}</span>
        </div>
      </div>
      <section
        className="chart-shell"
        ref={chartRef}
        aria-label={`${m.title} historical chart and scenarios`}
      >
        <h3 className="chart-title">{m.tab}</h3>
        <p className="chart-subtitle">
          {m.country}. {m.frequency}. {m.unit}. Latest: {periodLabel(last.date)}
        </p>
        <div className="chart-toolbar">
          <div className="chart-legend">
            <span>
              <i style={{ borderTop: '2px solid var(--foreground)' }} />
              Observed
            </span>
            {names.map((n, i) => (
              <span key={n}>
                <i className="dashed" style={{ borderColor: colours[i] }} />
                {n}
              </span>
            ))}
          </div>
        </div>
        <div className="chart-frame">
          <ResponsiveContainer
            width="100%"
            height="100%"
            minWidth={0}
            initialDimension={{ width: 1000, height: 335 }}
          >
            <LineChart
              data={records}
              margin={{ top: 28, right: 24, bottom: 8, left: 0 }}
            >
              <CartesianGrid vertical={false} stroke="#dce1e5" />
              <XAxis
                dataKey="time"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                ticks={years}
                tickFormatter={(v) => String(new Date(v).getUTCFullYear())}
                axisLine={false}
                tickLine={false}
                minTickGap={25}
                tick={{ fill: '#66737e', fontSize: 13 }}
              />
              <YAxis
                domain={scale.domain}
                ticks={scale.ticks}
                axisLine={false}
                tickLine={false}
                width={52}
                tick={{ fill: '#66737e', fontSize: 13 }}
                tickFormatter={(v) =>
                  Number(v).toFixed(m.id === 'canada-vacancies' ? 1 : 0)
                }
              />
              <ReferenceArea
                x1={Date.parse(anchor.date)}
                x2={Date.parse(snapshot.horizon)}
                fill="var(--chart-projection)"
                fillOpacity={0.6}
              />
              <ReferenceLine
                x={Date.parse(anchor.date)}
                stroke="#8a969f"
                strokeDasharray="3 4"
                label={{
                  value: 'Scenarios →',
                  position: 'insideTopRight',
                  fill: '#65727d',
                  fontSize: 13,
                }}
              />
              <Tooltip
                labelFormatter={(v) =>
                  periodLabel(new Date(Number(v)).toISOString().slice(0, 10))
                }
                formatter={(v, name) => [
                  fmt(Number(v), m) +
                    (m.format === 'pp' ? ' percentage points' : ''),
                  name,
                ]}
                contentStyle={{
                  border: '1px solid var(--border)',
                  background: 'var(--paper)',
                  color: 'var(--foreground)',
                  borderRadius: 2,
                  fontSize: 14,
                }}
              />
              {names.map((n, i) => (
                <Line
                  key={n}
                  name={n}
                  dataKey={'s' + i}
                  stroke={colours[i]}
                  strokeWidth={2}
                  strokeDasharray={i === 0 ? '8 4' : i === 1 ? '5 4' : '2 4'}
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
              <Line
                name="Observed"
                dataKey="observed"
                stroke="var(--foreground)"
                strokeWidth={2.6}
                dot={false}
                activeDot={{ r: 4 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="chart-caption">
          <span className="chart-caption-text">
            Solid line: recorded data. Dashed lines: scenarios.
          </span>
          <span className="chart-actions">
            <a href={`/data/ai/${m.id}.csv`} download>
              Download CSV ↓
            </a>
            <ChartDownload
              chartRef={chartRef}
              filename={'salmonofdata-ai-' + m.id}
              freezeNote={`${copy.reading} Illustrative scenarios set 6 September 2026. Starting value: ${fmt(anchor.value, m)}${m.format === 'pp' ? ' percentage points' : ''} (${periodLabel(anchor.date)}). End date: December 2029.`}
            />
          </span>
        </div>
        <p className="chart-source">
          <strong>Source:</strong>{' '}
          <a href={m.sourceUrl} target="_blank" rel="noreferrer">
            {m.source} ↗
          </a>
        </p>
        <ChartLicence tracker="ai" metric={m.id} />
        <div className="chart-brand">SALMONOFDATA.COM</div>
      </section>
      <section className="scenario-section">
        <div className="section-line">
          <h2>Three paths to December 2029</h2>
          <span>
            Changes from {periodLabel(anchor.date)}: {fmt(anchor.value, m)}
            {m.format === 'pp' ? ' percentage points' : ''}.
          </span>
        </div>
        <div className="scenario-grid">
          {names.map((n, i) => (
            <article
              className="scenario-card"
              key={n}
              style={{ borderTopColor: colours[i] }}
            >
              <div className="scenario-name" style={{ color: colours[i] }}>
                {n}
              </div>
              <div className="target">
                {fmt(endpoint['s' + i], m)}{' '}
                <span>
                  {m.format === 'pp' ? 'percentage points' : 'by Dec 2029'}
                </span>
              </div>
              <p>
                {copy.subject} {m.deltas[i] > 0 ? 'rises' : 'falls'}{' '}
                {Math.abs(m.deltas[i])}
                {m.mode === 'percent'
                  ? '%'
                  : Math.abs(m.deltas[i]) === 1
                    ? ' percentage point'
                    : ' percentage points'}{' '}
                from its starting value.
              </p>
            </article>
          ))}
        </div>
      </section>
      <details className="data-details ai-method">
        <summary>
          How this is calculated <span>+</span>
        </summary>
        <div>
          <p>{m.definition}</p>
          {m.components.length > 0 && (
            <div className="components">
              {m.components
                .filter((c) => c.label !== 'High-path scale')
                .map((c) => (
                  <div key={c.label}>
                    <span>{c.label}</span>
                    <b>{c.value}</b>
                    <small>
                      {m.id === 'employment'
                        ? 'Payroll jobs. Latest month.'
                        : c.detail}
                    </small>
                  </div>
                ))}
            </div>
          )}
          {m.id === 'recruitment' && (
            <p>
              <a
                className="worked-example-link"
                href="/data/ai/recruitment-worked-example.md"
                download
              >
                Worked Excel example ↓
              </a>{' '}
              ·{' '}
              <a
                className="worked-example-link"
                href="/data/ai/recruitment-excel-inputs.csv"
                download
              >
                Source inputs for Excel ↓
              </a>
            </p>
          )}
          {m.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
          <p>
            Scenario lines run in straight lines from {periodLabel(anchor.date)}{' '}
            to December 2029. Their assumed changes are{' '}
            {m.deltas
              .map(
                (d) =>
                  `${d > 0 ? '+' : ''}${d}${m.mode === 'percent' ? '%' : ' percentage points'}`,
              )
              .join(', ')}
            , in the order shown above.
          </p>
          <p className="source-downloads">
            Source downloads:{' '}
            {sources
              .filter((s) => m.sourceFiles.includes(s.file))
              .map((s) => (
                <a key={s.file} href={s.url} target="_blank" rel="noreferrer">
                  {s.file} ↗
                </a>
              ))}
          </p>
        </div>
      </details>
    </>
  );
}
export function AITracker() {
  const [tab, setTab] = useState(snapshot.metrics[0].id);
  const updated = snapshot.actualsUpdatedAt || snapshot.actualsReviewedAt;
  return (
    <div className="ai-tracker">
      <p className="tracker-context">
        The three illustrative scenarios were set on 6 September 2026. New data
        are compared with the same paths. These measures track changes in the
        jobs market; they do not isolate AI’s effect.
      </p>
      <Tabs
        value={tab}
        onValueChange={(v) => setTab(String(v))}
        className="tracker-tabs"
      >
        <div className="tabs-scroll">
          <TabsList
            variant="line"
            className="metric-tabs"
            aria-label="AI displacement metrics"
          >
            {snapshot.metrics.map((m, i) => (
              <TabsTrigger key={m.id} value={m.id}>
                <span className="tab-number">
                  {String(i + 1).padStart(2, '0')}
                </span>
                {m.tab}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {snapshot.metrics.map((m) => (
          <TabsContent key={m.id} value={m.id}>
            <div className="metric-panel">
              <MetricView m={m} />
            </div>
          </TabsContent>
        ))}
      </Tabs>
      <details className="data-details tracker-methodology">
        <summary>
          Sources and methodology <span>+</span>
        </summary>
        <div className="details-body">
          <p>
            Data updated{' '}
            {new Date(updated + 'T00:00:00Z').toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              timeZone: 'UTC',
            })}
            . Each chart shows the period of its latest observation.{' '}
            <a href={`/data/ai/refresh-${updated}.json`} download>
              Update details ↓
            </a>
          </p>
          <p>
            The original definitions, starting values and scenarios are
            preserved in version {snapshot.version}. The first planned
            comparison is September 2027; the full evaluation rules are included
            in the saved definitions.
          </p>
          <div className="method-links">
            <a href="/data/ai/frozen-metrics-v1.json" download>
              Definitions and scenarios ↓
            </a>
            <a href="/data/ai/source-manifest.json" download>
              Source files ↓
            </a>
            <a href="/#calendar">Data release calendar →</a>
          </div>
        </div>
      </details>
    </div>
  );
}
