import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { BarsChart, ChartFrame, TrendChart } from '../../components/charts/Charts';
import { FoodChip } from '../../components/common/FoodChip';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { RangeSelect } from '../../components/common/RangeSelect';
import { ErrorBlock, LoadingBlock, QueryState } from '../../components/common/States';
import { get } from '../../services/api';
import { fmtDate, sentence, symptomLabel } from '../../utils/format';

function BestWorst() {
  const q = useQuery({ queryKey: ['best-worst'], queryFn: () => get('/ai/best-worst-days', { days: 60 }), retry: false });
  return (
    <Section title="Best days and worst days" description="Your calmest quarter of days next to your most symptomatic quarter, over the last 60 days.">
      <QueryState query={q}>
        {(d: any) => !d.available ? <p className="text-sm text-muted">{d.note}</p> : (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-md border border-line bg-surface">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="px-3 py-2 font-medium">Average on</th><th className="px-3 py-2 text-right font-medium">Best days ({d.best.days})</th><th className="px-3 py-2 text-right font-medium">Worst days ({d.worst.days})</th></tr></thead>
                <tbody className="num">
                  {[['Symptom severity', 'symptomBurden'], ['Sleep (hours)', 'sleepHours'], ['Stress (1-10)', 'stress'], ['Mood (1-5)', 'mood'], ['Water (ml)', 'waterMl'], ['Meal score', 'mealScore'], ['Meals logged', 'meals']].map(([label, k]) => (
                    <tr key={k} className="border-b border-line/60 last:border-0"><td className="px-3 py-2">{label}</td><td className="px-3 py-2 text-right">{d.best[k] ?? '-'}</td><td className="px-3 py-2 text-right">{d.worst[k] ?? '-'}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-sm font-medium">Show up more on worst days</p>
                <div className="flex flex-wrap gap-1.5">{d.moreOnWorstDays.length ? d.moreOnWorstDays.map((f: any) => <FoodChip key={f.key} picture foodId={f.key} name={f.label} sub={`${f.onWorstDays} vs ${f.onBestDays}`} />) : <span className="text-sm text-muted">No clear difference.</span>}</div>
              </div>
              <div>
                <p className="mb-2 text-sm font-medium">Show up more on best days</p>
                <div className="flex flex-wrap gap-1.5">{d.moreOnBestDays.length ? d.moreOnBestDays.map((f: any) => <FoodChip key={f.key} picture foodId={f.key} name={f.label} sub={`${f.onBestDays} vs ${f.onWorstDays}`} />) : <span className="text-sm text-muted">No clear difference.</span>}</div>
              </div>
            </div>
            <p className="text-xs text-muted">{d.note}</p>
          </div>
        )}
      </QueryState>
    </Section>
  );
}

export default function Analytics() {
  const [days, setDays] = useState(30);
  const q = useQuery({ queryKey: ['analytics', days], queryFn: () => get('/dashboard/analytics', { days }) });
  const d = q.data;
  const cats = Object.entries(d?.mealCategories ?? {}).map(([k, v]) => ({ name: sentence(k), count: v as number }));
  const syms = Object.entries(d?.symptomTypes ?? {}).map(([k, v]) => ({ name: symptomLabel(k), count: v as number })).sort((a, b) => b.count - a.count);
  return (
    <>
      <PageHeader title="Analytics" description="Trends across everything you log. All numbers come from your saved records." actions={<RangeSelect value={days} onChange={setDays} />} />
      {q.isLoading ? <LoadingBlock rows={8} /> : q.isError ? <ErrorBlock error={q.error} onRetry={() => q.refetch()} /> : d && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartFrame title="Symptom severity per day" summary={`Total symptom severity per day over ${days} days`} rows={d.series} columns={[{ key: 'day', label: 'Day' }, { key: 'symptoms', label: 'Records' }, { key: 'severity', label: 'Total severity' }]}>
              <BarsChart data={d.series} x="day" bars={[{ key: 'severity', label: 'Total severity' }]} />
            </ChartFrame>
            <ChartFrame title="Gut score and average meal score" summary="Daily gut score snapshots and average meal score" rows={d.series} columns={[{ key: 'day', label: 'Day' }, { key: 'gutScore', label: 'Gut score' }, { key: 'mealScore', label: 'Meal score' }]}>
              <TrendChart data={d.series} series={[{ key: 'gutScore', label: 'Gut score' }, { key: 'mealScore', label: 'Meal score', dashed: true }]} />
            </ChartFrame>
            <ChartFrame title="Sleep and stress" summary="Sleep hours and stress per day" rows={d.series} columns={[{ key: 'day', label: 'Day' }, { key: 'sleepHours', label: 'Sleep' }, { key: 'stress', label: 'Stress' }, { key: 'mood', label: 'Mood' }]}>
              <TrendChart data={d.series} series={[{ key: 'sleepHours', label: 'Sleep (h)' }, { key: 'stress', label: 'Stress', axis: 'right' }]} />
            </ChartFrame>
            <ChartFrame title="Water per day" summary={`Water per day against a ${d.hydrationGoalMl} ml goal`} rows={d.series} columns={[{ key: 'day', label: 'Day' }, { key: 'waterMl', label: 'ml' }]}>
              <BarsChart data={d.series} x="day" bars={[{ key: 'waterMl', label: 'Water (ml)' }]} refLine={{ y: d.hydrationGoalMl, label: 'Goal' }} />
            </ChartFrame>
            <ChartFrame title="Meals per day" summary="Number of meals logged per day" height={200} rows={d.series} columns={[{ key: 'day', label: 'Day' }, { key: 'meals', label: 'Meals' }]}>
              <BarsChart data={d.series} x="day" bars={[{ key: 'meals', label: 'Meals' }]} />
            </ChartFrame>
            <div className="grid gap-4 sm:grid-cols-2">
              <ChartFrame title="Meal types" summary={cats.map((c) => `${c.name} ${c.count}`).join(', ')} height={200} rows={cats} columns={[{ key: 'name', label: 'Meal' }, { key: 'count', label: 'Count' }]}>
                <BarsChart data={cats} x="name" layout="vertical" bars={[{ key: 'count', label: 'Meals' }]} />
              </ChartFrame>
              <ChartFrame title="Symptom types" summary={syms.map((c) => `${c.name} ${c.count}`).join(', ')} height={200} rows={syms} columns={[{ key: 'name', label: 'Symptom' }, { key: 'count', label: 'Count' }]}>
                <BarsChart data={syms} x="name" layout="vertical" bars={[{ key: 'count', label: 'Times' }]} />
              </ChartFrame>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">Showing {fmtDate(d.series[0]?.day)} to {fmtDate(d.series[d.series.length - 1]?.day)}. Empty days are left as gaps.</p>
          <div className="mt-10"><BestWorst /></div>
        </>
      )}
    </>
  );
}
