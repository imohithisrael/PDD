import { useQuery } from '@tanstack/react-query';
import { ChartFrame, Meter, TrendChart } from '../../components/charts/Charts';
import { Disclaimer } from '../../components/common/Disclaimer';
import { PersonalBadge } from '../../components/common/FoodChip';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { ErrorBlock, LoadingBlock } from '../../components/common/States';
import { BristolIcon } from '../../features/forms';
import { get } from '../../services/api';
import { STOOL_COLOURS, fmtDateTime, sentence, symptomLabel } from '../../utils/format';

const hourLabel = (h: number) => {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return `${hh}:${String(mm).padStart(2, '0')}`;
};

export default function GutTwin() {
  const q = useQuery({ queryKey: ['twin'], queryFn: () => get('/dashboard/digital-gut-twin') });
  const d = q.data;
  return (
    <>
      <PageHeader title="Digital Gut Twin" description="A profile of your recorded habits and reactions over the last 60 days. It updates every time you add a record." />
      {q.isLoading ? <LoadingBlock rows={8} /> : q.isError ? <ErrorBlock error={q.error} onRetry={() => q.refetch()} /> : d && (
        <div className="grid gap-x-10 lg:grid-cols-[1.5fr_1fr]">
          <div className="min-w-0">
            <Section title="What stands out" description="Each line names the records it came from.">
              {d.observations.length ? (
                <ul className="space-y-3">
                  {d.observations.map((o: any, i: number) => (
                    <li key={i} className="border-l-2 border-secondary pl-3">
                      <p className="text-sm text-ink">{o.text}</p>
                      <p className="text-xs text-muted">From: {o.source}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">Nothing yet. Observations appear once there are at least five records of a kind.</p>}
            </Section>

            <Section title="How foods have gone for you" description="Share of meals followed by a digestive symptom within 6 hours.">
              {!d.foodResponse.available ? <p className="text-sm text-muted">The analysis service is not reachable right now, so this section is empty. Everything else on this page still works.</p> : d.foodResponse.foods.length === 0 ? <p className="text-sm text-muted">No food has been eaten at least twice yet.</p> : (
                <>
                  <ul className="divide-y divide-line rounded-md border border-line bg-surface">
                    {d.foodResponse.foods.map((f: any) => (
                      <li key={f.key} className="grid grid-cols-[1fr_7rem_auto] items-center gap-3 px-3 py-2 text-sm">
                        <span>{f.label}</span>
                        <span className="num text-xs text-muted">{f.reactions} of {f.exposures} meals</span>
                        <PersonalBadge badge={f.badge} small />
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-muted">{d.foodResponse.dataSufficiency.note}</p>
                </>
              )}
            </Section>

            {d.gutScoreHistory.length > 1 && (
              <Section title="Gut score history">
                <ChartFrame title="Daily gut score" summary="Daily gut score snapshots" height={200} rows={d.gutScoreHistory} columns={[{ key: 'day', label: 'Day' }, { key: 'score', label: 'Score' }]}>
                  <TrendChart data={d.gutScoreHistory} series={[{ key: 'score', label: 'Gut score' }]} />
                </ChartFrame>
              </Section>
            )}

            <Section title="Recent changes" description="Last 14 days compared with the 14 days before.">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="py-2 font-medium">Measure</th><th className="py-2 text-right font-medium">Before</th><th className="py-2 text-right font-medium">Recent</th></tr></thead>
                <tbody className="num">{d.recentChanges.map((r: any) => <tr key={r.metric} className="border-b border-line/60"><td className="py-2 font-sans">{r.metric}</td><td className="py-2 text-right">{r.previous ?? '-'}</td><td className="py-2 text-right">{r.recent ?? '-'}</td></tr>)}</tbody>
              </table>
            </Section>
          </div>

          <aside className="min-w-0">
            <Section title="Data completeness" description="Share of the last 30 days with each kind of record.">
              <p className="num mb-3 text-2xl font-semibold">{Math.round(d.dataCompleteness.overall * 100)}%</p>
              <ul className="space-y-2">
                {Object.entries(d.dataCompleteness.byType).map(([k, v]: any) => (
                  <li key={k} className="grid grid-cols-[5rem_1fr_2.5rem] items-center gap-2 text-sm"><span>{sentence(k)}</span><Meter value={v} max={1} label={`${k} ${Math.round(v * 100)}%`} /><span className="num text-right text-xs text-muted">{Math.round(v * 100)}%</span></li>
                ))}
              </ul>
            </Section>
            <Section title="Most eaten">
              {d.frequentFoods.length ? <ol className="space-y-1 text-sm">{d.frequentFoods.map((f: any) => <li key={f.name} className="flex justify-between"><span>{f.name}</span><span className="num text-muted">{f.count}</span></li>)}</ol> : <p className="text-sm text-muted">No meals yet.</p>}
            </Section>
            <Section title="Symptoms">
              {d.symptomPattern.length ? <ul className="space-y-1 text-sm">{d.symptomPattern.map((s: any) => <li key={s.type} className="flex justify-between"><span>{symptomLabel(s.type)}</span><span className="num text-muted">{s.count} times, avg {s.averageSeverity}</span></li>)}</ul> : <p className="text-sm text-muted">No symptoms recorded.</p>}
            </Section>
            <Section title="Meal timing">
              <ul className="space-y-1 text-sm">{d.mealTiming.byCategory.map((m: any) => <li key={m.category} className="flex justify-between"><span>{sentence(m.category)}</span><span className="num text-muted">around {hourLabel(m.averageHour)}</span></li>)}</ul>
              {d.mealTiming.lateDinnerShare != null && <p className="mt-2 text-sm">{Math.round(d.mealTiming.lateDinnerShare * 100)}% of dinners at 9 pm or later.</p>}
            </Section>
            <Section title="Sleep and stress">
              <p className="text-sm">Average sleep {d.sleep.averageHours ?? '-'} h over {d.sleep.records} nights. Average stress {d.stress.average ?? '-'} out of 10.</p>
            </Section>
            <Section title="Stool pattern">
              {d.stool.records ? (
                <>
                  <ul className="space-y-1 text-sm">{Object.entries(d.stool.bristol).map(([k, v]: any) => <li key={k} className="flex items-center gap-2"><BristolIcon type={Number(k)} className="h-4 w-8" /><span className="flex-1">Type {k}</span><span className="num text-muted">{v}</span></li>)}</ul>
                  {Object.keys(d.stool.colours).length > 0 && <p className="mt-2 text-xs text-muted">Colours: {Object.entries(d.stool.colours).map(([k, v]) => `${STOOL_COLOURS.find((c) => c.value === k)?.label ?? k} ${v}`).join(', ')}</p>}
                </>
              ) : <p className="text-sm text-muted">No stool records.</p>}
            </Section>
          </aside>
          <div className="lg:col-span-2">
            <p className="mb-4 text-sm text-muted">{d.howItWorks} Generated {fmtDateTime(d.generatedAt)}.</p>
            <Disclaimer />
          </div>
        </div>
      )}
    </>
  );
}
