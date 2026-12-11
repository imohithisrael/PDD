import { useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fmtDate } from '../lib/format';
import { useTheme } from '../lib/theme';
import { Panel, T } from './ui';

// Measures the width it is given, so charts fill the phone's screen in any orientation.
function useWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [w, setW] = useState(0);
  return [w, (e) => setW(Math.round(e.nativeEvent.layout.width))];
}

const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
};
const dayLabel = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? fmtDate(`${v.slice(0, 10)}T12:00:00`) : String(v ?? ''));

// A titled frame with a one-line summary for screen readers and a legend.
export function ChartCard({ title, summary, legend, children }: { title: string; summary: string; legend?: { label: string; color: string; dashed?: boolean }[]; children: ReactNode }) {
  return (
    <Panel style={{ marginBottom: 14 }} pad={14}>
      <T size={14} weight="600">{title}</T>
      {legend && legend.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 }}>
          {legend.map((l) => (
            <View key={l.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 14, height: 3, backgroundColor: l.color, opacity: l.dashed ? 0.6 : 1 }} />
              <T tone="muted" size={12}>{l.label}</T>
            </View>
          ))}
        </View>
      ) : null}
      <View accessible accessibilityLabel={`${title}. ${summary}`} style={{ marginTop: 8 }}>{children}</View>
    </Panel>
  );
}

const PAD = { l: 34, r: 10, t: 8, b: 22 };

// Vertical bars, one per row (days, types, hours). Empty values are left as gaps.
export function BarChart<R extends Record<string, any>>({ data, x, y, height = 170, refLine, colorFor, xFormat = dayLabel }: {
  data: R[]; x: keyof R; y: keyof R; height?: number; refLine?: { y: number; label: string }; colorFor?: (r: R) => string; xFormat?: (v: unknown) => string;
}) {
  const { c } = useTheme();
  const [w, onLayout] = useWidth();
  const vals = data.map((r) => Number(r[y] ?? 0) || 0);
  const max = niceMax(Math.max(...vals, refLine?.y ?? 0, 1));
  const iw = Math.max(0, w - PAD.l - PAD.r);
  const ih = height - PAD.t - PAD.b;
  const step = data.length ? iw / data.length : 0;
  const bw = Math.max(2, Math.min(28, step * 0.7));
  const every = data.length <= 12 ? 1 : Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(iw / 52))));
  const Y = (v: number) => PAD.t + ih - (v / max) * ih;
  return (
    <View onLayout={onLayout} style={{ height }}>
      {w > 0 && (
        <Svg width={w} height={height}>
          {[0, 0.5, 1].map((f) => (
            <G key={f}>
              <Line x1={PAD.l} x2={w - PAD.r} y1={Y(max * f)} y2={Y(max * f)} stroke={c.line} strokeWidth={1} />
              <SvgText x={PAD.l - 5} y={Y(max * f) + 4} fontSize={10} fill={c.muted} textAnchor="end">{Math.round(max * f)}</SvgText>
            </G>
          ))}
          {data.map((r, i) => {
            const v = vals[i];
            const cx = PAD.l + step * i + step / 2;
            return (
              <G key={i}>
                {v > 0 && <Rect x={cx - bw / 2} y={Y(v)} width={bw} height={Math.max(1, PAD.t + ih - Y(v))} rx={2} fill={colorFor?.(r) ?? c.secondary} />}
                {i % every === 0 && <SvgText x={cx} y={height - 6} fontSize={10} fill={c.muted} textAnchor="middle">{xFormat(r[x])}</SvgText>}
              </G>
            );
          })}
          {refLine && (
            <G>
              <Line x1={PAD.l} x2={w - PAD.r} y1={Y(refLine.y)} y2={Y(refLine.y)} stroke={c.warn} strokeDasharray="4 4" strokeWidth={1.2} />
              <SvgText x={w - PAD.r} y={Y(refLine.y) - 4} fontSize={10} fill={c.warn} textAnchor="end">{refLine.label}</SvgText>
            </G>
          )}
        </Svg>
      )}
    </View>
  );
}

// Horizontal bars for a short list of named counts. Built from plain views so long names wrap.
export function HBars({ rows, unit = '' }: { rows: { label: string; value: number }[]; unit?: string }) {
  const { c } = useTheme();
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <View style={{ gap: 8 }}>
      {rows.map((r) => (
        <View key={r.label} style={{ gap: 3 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T size={13} style={{ flex: 1 }} numberOfLines={2}>{r.label}</T>
            <T size={13} tone="muted" mono>{r.value}{unit}</T>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: c.sunken }}>
            <View style={{ width: `${(r.value / max) * 100}%`, height: 8, borderRadius: 4, backgroundColor: c.secondary }} />
          </View>
        </View>
      ))}
    </View>
  );
}

export interface LineSeries { key: string; label: string; axis?: 'left' | 'right'; dashed?: boolean }

// One or two lines over days. A second series can use its own scale on the right.
export function LineChart<R extends Record<string, any>>({ data, series, x = 'day', height = 180, refLine }: {
  data: R[]; series: LineSeries[]; x?: keyof R; height?: number; refLine?: { y: number; label: string };
}) {
  const { c } = useTheme();
  const [w, onLayout] = useWidth();
  const colors = [c.secondary, c.warn, c.primary];
  const hasRight = series.some((s) => s.axis === 'right');
  const pad = { ...PAD, r: hasRight ? 30 : 10 };
  const iw = Math.max(0, w - pad.l - pad.r);
  const ih = height - pad.t - pad.b;
  const maxFor = (axis: 'left' | 'right') => niceMax(Math.max(...series.filter((s) => (s.axis ?? 'left') === axis).flatMap((s) => data.map((r) => Number(r[s.key]) || 0)), axis === 'left' ? refLine?.y ?? 0 : 0, 1));
  const maxL = maxFor('left');
  const maxR = hasRight ? maxFor('right') : 1;
  const X = (i: number) => pad.l + (data.length > 1 ? (iw * i) / (data.length - 1) : iw / 2);
  const Y = (v: number, axis: 'left' | 'right' = 'left') => pad.t + ih - (v / (axis === 'right' ? maxR : maxL)) * ih;
  const every = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(iw / 52))));

  // Missing days break the line instead of dropping it to zero.
  const path = (key: string, axis: 'left' | 'right') => {
    let d = '';
    let pen = false;
    data.forEach((r, i) => {
      const v = r[key];
      if (v == null || v === '') { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(Number(v), axis).toFixed(1)} `;
      pen = true;
    });
    return d;
  };

  return (
    <View onLayout={onLayout} style={{ height }}>
      {w > 0 && (
        <Svg width={w} height={height}>
          {[0, 0.5, 1].map((f) => (
            <G key={f}>
              <Line x1={pad.l} x2={w - pad.r} y1={Y(maxL * f)} y2={Y(maxL * f)} stroke={c.line} strokeWidth={1} />
              <SvgText x={pad.l - 5} y={Y(maxL * f) + 4} fontSize={10} fill={c.muted} textAnchor="end">{Math.round(maxL * f)}</SvgText>
              {hasRight && <SvgText x={w - pad.r + 5} y={Y(maxL * f) + 4} fontSize={10} fill={c.muted}>{Math.round(maxR * f)}</SvgText>}
            </G>
          ))}
          {refLine && <Line x1={pad.l} x2={w - pad.r} y1={Y(refLine.y)} y2={Y(refLine.y)} stroke={c.muted} strokeDasharray="3 4" />}
          {series.map((s, si) => {
            const axis = s.axis ?? 'left';
            const col = colors[si % colors.length];
            return (
              <G key={s.key}>
                <Path d={path(s.key, axis)} stroke={col} strokeWidth={2} fill="none" strokeDasharray={s.dashed ? '5 4' : undefined} strokeLinejoin="round" />
                {data.map((r, i) => (r[s.key] != null && r[s.key] !== '' && data.length <= 31 ? <Circle key={i} cx={X(i)} cy={Y(Number(r[s.key]), axis)} r={2.2} fill={col} /> : null))}
              </G>
            );
          })}
          {data.map((r, i) => (i % every === 0 ? <SvgText key={i} x={X(i)} y={height - 6} fontSize={10} fill={c.muted} textAnchor="middle">{dayLabel(r[x])}</SvgText> : null))}
        </Svg>
      )}
    </View>
  );
}

export function lineLegend(series: LineSeries[], c: { secondary: string; warn: string; primary: string }) {
  const colors = [c.secondary, c.warn, c.primary];
  return series.map((s, i) => ({ label: s.label, color: colors[i % colors.length], dashed: s.dashed }));
}

// One dot per day, for the gut-brain correlations.
export function ScatterPlot({ points, xLabel, yLabel, height = 220 }: { points: { x: number; y: number }[]; xLabel: string; yLabel: string; height?: number }) {
  const { c } = useTheme();
  const [w, onLayout] = useWidth();
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs, 0), Math.max(...xs, 1)];
  const [y0, y1] = [Math.min(...ys, 0), Math.max(...ys, 1)];
  const pad = { l: 34, r: 10, t: 8, b: 30 };
  const iw = Math.max(0, w - pad.l - pad.r);
  const ih = height - pad.t - pad.b;
  const X = (v: number) => pad.l + ((v - x0) / (x1 - x0 || 1)) * iw;
  const Y = (v: number) => pad.t + ih - ((v - y0) / (y1 - y0 || 1)) * ih;
  return (
    <View onLayout={onLayout} style={{ height }}>
      {w > 0 && (
        <Svg width={w} height={height}>
          <Line x1={pad.l} x2={w - pad.r} y1={pad.t + ih} y2={pad.t + ih} stroke={c.line} />
          <Line x1={pad.l} x2={pad.l} y1={pad.t} y2={pad.t + ih} stroke={c.line} />
          <SvgText x={pad.l - 5} y={pad.t + 8} fontSize={10} fill={c.muted} textAnchor="end">{Math.round(y1)}</SvgText>
          <SvgText x={pad.l - 5} y={pad.t + ih} fontSize={10} fill={c.muted} textAnchor="end">{Math.round(y0)}</SvgText>
          <SvgText x={pad.l} y={height - 16} fontSize={10} fill={c.muted}>{Math.round(x0)}</SvgText>
          <SvgText x={w - pad.r} y={height - 16} fontSize={10} fill={c.muted} textAnchor="end">{Math.round(x1)}</SvgText>
          <SvgText x={(pad.l + w - pad.r) / 2} y={height - 3} fontSize={11} fill={c.muted} textAnchor="middle">{xLabel}</SvgText>
          {points.map((p, i) => <Circle key={i} cx={X(p.x)} cy={Y(p.y)} r={4} fill={c.secondary} fillOpacity={0.55} />)}
        </Svg>
      )}
      <T tone="muted" size={11}>Up: {yLabel}</T>
    </View>
  );
}
