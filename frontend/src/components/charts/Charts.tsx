import { useEffect, useState, type ReactNode } from 'react';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis,
} from 'recharts';
import { useTheme } from '../../context/ThemeContext';

// SVG attributes cannot read CSS variables, so the current theme colours are read once per theme change.
export function useChartColors() {
  const { isDark } = useTheme();
  const read = () => {
    const css = getComputedStyle(document.documentElement);
    const c = (n: string) => `rgb(${css.getPropertyValue(`--${n}`).trim().replace(/ /g, ',')})`;
    return { primary: c('primary'), secondary: c('secondary'), muted: c('muted'), line: c('line'), ink: c('ink'), warn: c('warn'), danger: c('danger'), good: c('good'), amber: c('amber'), surface: c('surface') };
  };
  const [colors, setColors] = useState(read);
  useEffect(() => setColors(read()), [isDark]);
  return colors;
}

export interface SeriesDef { key: string; label: string; color?: string; axis?: 'left' | 'right'; dashed?: boolean }

// Every chart has a text summary for screen readers and a button that shows the same numbers as a table.
export function ChartFrame({ title, summary, height = 240, rows, columns, children }: { title: string; summary: string; height?: number; rows?: Record<string, any>[]; columns?: { key: string; label: string }[]; children: ReactNode }) {
  const [table, setTable] = useState(false);
  return (
    <figure className="panel p-4">
      <figcaption className="mb-3 flex items-start justify-between gap-2">
        <span className="text-sm font-medium text-ink">{title}</span>
        {rows && columns && (
          <button className="text-xs text-muted hover:text-ink" onClick={() => setTable(!table)} aria-pressed={table}>{table ? 'Show chart' : 'Show as table'}</button>
        )}
      </figcaption>
      <p className="sr-only">{summary}</p>
      {table && rows && columns ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-muted">{columns.map((c) => <th key={c.key} className="py-1.5 pr-3 font-medium">{c.label}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line/60">{columns.map((c) => <td key={c.key} className="num py-1.5 pr-3">{r[c.key] ?? '-'}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div style={{ height }} aria-hidden="true">{children}</div>
      )}
    </figure>
  );
}

const tick = (c: ReturnType<typeof useChartColors>) => ({ fill: c.muted, fontSize: 11 });
const shortDay = (d: string) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : d);

export function TrendChart({ data, x = 'day', series, refLine, yLabel, rightLabel }: { data: any[]; x?: string; series: SeriesDef[]; refLine?: { y: number; label: string }; yLabel?: string; rightLabel?: string }) {
  const c = useChartColors();
  const palette = [c.secondary, c.warn, c.primary, c.muted];
  const hasRight = series.some((s) => s.axis === 'right');
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 6, right: hasRight ? 4 : 12, bottom: 0, left: -8 }}>
        <CartesianGrid stroke={c.line} vertical={false} />
        <XAxis dataKey={x} tick={tick(c)} tickFormatter={shortDay} tickLine={false} axisLine={{ stroke: c.line }} minTickGap={18} />
        <YAxis yAxisId="left" tick={tick(c)} tickLine={false} axisLine={false} width={44} label={yLabel ? { value: yLabel, angle: -90, position: 'insideLeft', fill: c.muted, fontSize: 11, dx: 14 } : undefined} />
        {hasRight && <YAxis yAxisId="right" orientation="right" tick={tick(c)} tickLine={false} axisLine={false} width={36} label={rightLabel ? { value: rightLabel, angle: 90, position: 'insideRight', fill: c.muted, fontSize: 11 } : undefined} />}
        <Tooltip contentStyle={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 6, fontSize: 12 }} labelFormatter={shortDay} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {refLine && <ReferenceLine yAxisId="left" y={refLine.y} stroke={c.muted} strokeDasharray="4 4" label={{ value: refLine.label, fill: c.muted, fontSize: 11, position: 'insideTopRight' }} />}
        {series.map((s, i) => (
          <Line key={s.key} yAxisId={s.axis ?? 'left'} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? palette[i % palette.length]} strokeWidth={2} strokeDasharray={s.dashed ? '5 4' : undefined} dot={data.length < 20 ? { r: 2.5 } : false} connectNulls={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function BarsChart({ data, x, bars, layout = 'horizontal', refLine, colorFor, labelWidth = 120 }: { data: any[]; x: string; bars: SeriesDef[]; layout?: 'horizontal' | 'vertical'; refLine?: { y: number; label: string }; colorFor?: (row: any) => string | undefined; labelWidth?: number }) {
  const c = useChartColors();
  const palette = [c.secondary, c.warn, c.primary];
  const vertical = layout === 'vertical';
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout={vertical ? 'vertical' : 'horizontal'} margin={{ top: 6, right: 12, bottom: 0, left: vertical ? 8 : -8 }}>
        <CartesianGrid stroke={c.line} horizontal={!vertical} vertical={vertical} />
        {vertical ? (
          <>
            <XAxis type="number" tick={tick(c)} tickLine={false} axisLine={false} allowDecimals={false} />
            <YAxis type="category" dataKey={x} tick={tick(c)} tickLine={false} axisLine={false} width={labelWidth} interval={0} />
          </>
        ) : (
          <>
            <XAxis dataKey={x} tick={tick(c)} tickFormatter={shortDay} tickLine={false} axisLine={{ stroke: c.line }} minTickGap={12} />
            <YAxis tick={tick(c)} tickLine={false} axisLine={false} width={44} allowDecimals={false} />
          </>
        )}
        <Tooltip cursor={{ fill: c.line, opacity: 0.4 }} contentStyle={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 6, fontSize: 12 }} labelFormatter={shortDay} />
        {bars.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {refLine && <ReferenceLine y={refLine.y} stroke={c.muted} strokeDasharray="4 4" label={{ value: refLine.label, fill: c.muted, fontSize: 11, position: 'insideTopRight' }} />}
        {bars.map((b, i) => (
          <Bar key={b.key} dataKey={b.key} name={b.label} fill={b.color ?? palette[i % palette.length]} radius={vertical ? [0, 3, 3, 0] : [3, 3, 0, 0]} maxBarSize={28}>
            {colorFor && data.map((row, j) => <Cell key={j} fill={colorFor(row) ?? b.color ?? palette[i % palette.length]} />)}
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ScatterPlot({ points, xLabel, yLabel }: { points: { x: number; y: number }[]; xLabel: string; yLabel: string }) {
  const c = useChartColors();
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ScatterChart margin={{ top: 6, right: 12, bottom: 18, left: -4 }}>
        <CartesianGrid stroke={c.line} />
        <XAxis type="number" dataKey="x" name={xLabel} tick={tick(c)} label={{ value: xLabel, position: 'insideBottom', offset: -8, fill: c.muted, fontSize: 11 }} />
        <YAxis type="number" dataKey="y" name={yLabel} tick={tick(c)} width={44} label={{ value: yLabel, angle: -90, position: 'insideLeft', fill: c.muted, fontSize: 11, dx: 14 }} />
        <ZAxis range={[36, 36]} />
        <Tooltip contentStyle={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 6, fontSize: 12 }} />
        <Scatter data={points} fill={c.secondary} fillOpacity={0.7} />
      </ScatterChart>
    </ResponsiveContainer>
  );
}

// A horizontal bar for one value against a scale, used for factor breakdowns and nutrient targets.
export function Meter({ value, max, tone = 'secondary', label }: { value: number | null; max: number; tone?: 'secondary' | 'warn' | 'danger' | 'good'; label: string }) {
  const pct = value == null ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  const bg = { secondary: 'bg-secondary', warn: 'bg-warn', danger: 'bg-danger', good: 'bg-good' }[tone];
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-sunken" role="meter" aria-label={label} aria-valuenow={value ?? 0} aria-valuemin={0} aria-valuemax={max}>
      <div className={`h-full rounded-full ${bg}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
