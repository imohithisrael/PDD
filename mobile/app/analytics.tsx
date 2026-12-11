import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { BarChart, ChartCard, HBars, LineChart, lineLegend } from '../src/components/charts';
import { FoodChip } from '../src/components/FoodChip';
import { ErrorBlock, KV, Loading, Panel, QueryState, Screen, Section, T } from '../src/components/ui';
import { RangePicker } from '../src/features/widgets';
import { get } from '../src/lib/api';
import { fmtDate, sentence, symptomLabel } from '../src/lib/format';
import { useTheme } from '../src/lib/theme';

function BestWorst() {
  const q = useQuery({ queryKey: ['best-worst'], queryFn: () => get('/ai/best-worst-days', { days: 60 }), retry: false });
  const rows: [string, string][] = [['Symptom severity', 'symptomBurden'], ['Sleep (hours)', 'sleepHours'], ['Stress (1-10)', 'stress'], ['Mood (1-5)', 'mood'], ['Water (ml)', 'waterMl'], ['Meal score', 'mealScore'], ['Meals logged', 'meals']];
  return (
    <Section title="Best days and worst days" description="Your calmest quarter of days next to your most symptomatic quarter, over the last 60 days.">
      <QueryState query={q}>
        {(d: any) => !d.available ? <T tone="muted" size={14}>{d.note}</T> : (
          <View style={{ gap: 14 }}>
            <Panel pad={12}>
              <KV label="Average on" value={<T tone="muted" size={13}>Best ({d.best.days}) / Worst ({d.worst.days})</T>} />
              {rows.map(([label, k], i) => <KV key={k} label={label} value={`${d.best[k] ?? '-'}  /  ${d.worst[k] ?? '-'}`} last={i === rows.length - 1} />)}
            </Panel>
            <View>
              <T size={14} weight="600" style={{ marginBottom: 6 }}>Show up more on worst days</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{d.moreOnWorstDays.length ? d.moreOnWorstDays.map((f: any) => <FoodChip key={f.key} foodId={f.key} name={f.label} sub={`${f.onWorstDays} vs ${f.onBestDays}`} />) : <T tone="muted" size={14}>No clear difference.</T>}</View>
            </View>
            <View>
              <T size={14} weight="600" style={{ marginBottom: 6 }}>Show up more on best days</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{d.moreOnBestDays.length ? d.moreOnBestDays.map((f: any) => <FoodChip key={f.key} foodId={f.key} name={f.label} sub={`${f.onBestDays} vs ${f.onWorstDays}`} />) : <T tone="muted" size={14}>No clear difference.</T>}</View>
            </View>
            <T tone="muted" size={12}>{d.note}</T>
          </View>
        )}
      </QueryState>
    </Section>
  );
}

export default function Analytics() {
  const { c } = useTheme();
  const [days, setDays] = useState(30);
  const q = useQuery({ queryKey: ['analytics', days], queryFn: () => get('/dashboard/analytics', { days }) });
  const d: any = q.data;
  const cats = Object.entries(d?.mealCategories ?? {}).map(([k, v]) => ({ label: sentence(k), value: v as number }));
  const syms = Object.entries(d?.symptomTypes ?? {}).map(([k, v]) => ({ label: symptomLabel(k), value: v as number })).sort((a, b) => b.value - a.value);
  const scores = [{ key: 'gutScore', label: 'Gut score' }, { key: 'mealScore', label: 'Meal score', dashed: true }];
  const sleep = [{ key: 'sleepHours', label: 'Sleep (h)' }, { key: 'stress', label: 'Stress', axis: 'right' as const }];
  return (
    <Screen title="Analytics" intro="Trends across everything you log. All numbers come from your saved records." onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <RangePicker value={days} onChange={setDays} />
      <View style={{ height: 14 }} />
      {q.isLoading ? <Loading /> : q.isError ? <ErrorBlock error={q.error} onRetry={() => q.refetch()} /> : d && (
        <>
          <ChartCard title="Symptom severity per day" summary={`Total symptom severity per day over ${days} days`}><BarChart data={d.series} x="day" y="severity" /></ChartCard>
          <ChartCard title="Gut score and average meal score" summary="Daily gut score snapshots and average meal score" legend={lineLegend(scores, c)}><LineChart data={d.series} series={scores} /></ChartCard>
          <ChartCard title="Sleep and stress" summary="Sleep hours and stress per day" legend={lineLegend(sleep, c)}><LineChart data={d.series} series={sleep} /></ChartCard>
          <ChartCard title="Water per day" summary={`Water per day against a ${d.hydrationGoalMl} ml goal`}><BarChart data={d.series} x="day" y="waterMl" refLine={{ y: d.hydrationGoalMl, label: 'Goal' }} /></ChartCard>
          <ChartCard title="Meals per day" summary="Number of meals logged per day"><BarChart data={d.series} x="day" y="meals" height={140} /></ChartCard>
          {cats.length > 0 && <ChartCard title="Meal types" summary={cats.map((x) => `${x.label} ${x.value}`).join(', ')}><HBars rows={cats} /></ChartCard>}
          {syms.length > 0 && <ChartCard title="Symptom types" summary={syms.map((x) => `${x.label} ${x.value}`).join(', ')}><HBars rows={syms} /></ChartCard>}
          <T tone="muted" size={12}>Showing {fmtDate(`${d.series[0]?.day}T12:00:00`)} to {fmtDate(`${d.series[d.series.length - 1]?.day}T12:00:00`)}. Empty days are left as gaps.</T>
          <BestWorst />
        </>
      )}
    </Screen>
  );
}
