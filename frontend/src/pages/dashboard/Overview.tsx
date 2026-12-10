import { useMutation, useQuery } from '@tanstack/react-query';
import { Activity, Moon, Plus, RefreshCw, Utensils } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChartFrame, Meter, TrendChart } from '../../components/charts/Charts';
import { Drawer } from '../../components/common/Drawer';
import { LoggingCalendar } from '../../components/charts/LoggingCalendar';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { RangeSelect } from '../../components/common/RangeSelect';
import { EmptyState, ErrorBlock, LoadingBlock } from '../../components/common/States';
import { StatStrip } from '../../components/dashboard/StatStrip';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { MealForm, MoodForm, SleepForm, SymptomForm } from '../../features/forms';
import { useRefreshAfterChange } from '../../hooks/useData';
import { errorMessage, get, post } from '../../services/api';
import { fmtTime, relativeDay, symptomLabel } from '../../utils/format';
import { QuickWater } from './Water';

type Quick = 'meal' | 'symptom' | 'sleep' | 'mood' | null;

function GutScorePanel({ score }: { score: any }) {
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const recalc = useMutation({
    mutationFn: () => post('/gut-score/calculate'),
    onSuccess: (r: any) => {
      notify(r.data.score == null ? 'Not enough data yet to give a score' : `Gut score updated: ${r.data.score}`);
      refresh();
    },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  return (
    <div className="panel p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Gut score (experimental wellness indicator)</p>
          {score?.score != null ? (
            <p className="mt-1 flex items-baseline gap-2"><span className="num font-brand text-4xl font-semibold text-primary">{score.score}</span><span className="text-sm text-muted">/ 100, {score.category}</span></p>
          ) : (
            <p className="mt-2 text-lg font-medium">Not enough data yet</p>
          )}
        </div>
        <button className="btn-quiet py-1.5" onClick={() => recalc.mutate()} disabled={recalc.isPending}><RefreshCw className={`h-3.5 w-3.5 ${recalc.isPending ? 'animate-spin' : ''}`} /> Recalculate</button>
      </div>
      {score?.factors ? (
        <ul className="mt-5 space-y-2.5">
          {score.factors.map((f: any) => (
            <li key={f.key} className="grid grid-cols-[7.5rem_1fr_3.5rem] items-center gap-3 text-sm">
              <span className="truncate" title={f.detail}>{f.label}</span>
              {f.value == null ? <span className="text-xs text-muted">{f.detail}</span> : <Meter value={f.points} max={f.weight} label={`${f.label}: ${f.points} of ${f.weight}`} tone={f.value < 0.5 ? 'warn' : 'secondary'} />}
              <span className="num text-right text-xs text-muted">{f.value == null ? '' : `${f.points}/${f.weight}`}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">Record meals, sleep, water, stress and symptoms for three or more days. The score then updates every time you add a record.</p>
      )}
      <p className="mt-4 text-xs text-muted">Version {score?.version ?? 'v1.0'}. Built from your last 7 days. It is not a clinical score. <Link to="/app/model-card" className="text-secondary hover:underline">How it is calculated</Link></p>
    </div>
  );
}

export default function Overview() {
  const { user, preferences } = useAuth();
  const [days, setDays] = useState<number>(preferences?.dashboardPreferences?.defaultRangeDays ?? 7);
  const [quick, setQuick] = useState<Quick>(null);
  const overview = useQuery({ queryKey: ['overview', days], queryFn: () => get('/dashboard/overview', { days }) });
  const activity = useQuery({ queryKey: ['recent-activity'], queryFn: () => get<any[]>('/dashboard/recent-activity') });
  const analytics = useQuery({ queryKey: ['analytics', days], queryFn: () => get('/dashboard/analytics', { days }) });
  const o = overview.data;
  const firstName = user?.name.split(' ')[0];
  const isNew = o && o.counts.meals === 0 && o.counts.symptoms === 0 && o.counts.waterEntries === 0;

  return (
    <>
      <PageHeader
        title={`Hello, ${firstName}`}
        description={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
        actions={<>
          <RangeSelect value={days} onChange={setDays} />
          <button className="btn-quiet" onClick={() => { overview.refetch(); activity.refetch(); analytics.refetch(); }} aria-label="Refresh overview"><RefreshCw className="h-4 w-4" /></button>
        </>}
      />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <button className="btn-primary" onClick={() => setQuick('meal')}><Utensils className="h-4 w-4" /> Log a meal</button>
        <button className="btn-quiet" onClick={() => setQuick('symptom')}><Activity className="h-4 w-4" /> Symptom</button>
        <button className="btn-quiet" onClick={() => setQuick('sleep')}><Moon className="h-4 w-4" /> Sleep</button>
        <button className="btn-quiet" onClick={() => setQuick('mood')}><Plus className="h-4 w-4" /> Mood and stress</button>
        <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
        <QuickWater />
      </div>

      {overview.isLoading ? <LoadingBlock rows={5} /> : overview.isError ? <ErrorBlock error={overview.error} onRetry={() => overview.refetch()} /> : o && (
        <>
          {isNew && (
            <div className="mb-6">
              <EmptyState title="Your dashboard fills in as you log" picture="idli" action={<button className="btn-primary" onClick={() => setQuick('meal')}>Log your first meal</button>}>
                Start with what you ate today. After a few days of meals, water, sleep and symptoms, the gut score and pattern pages switch on.
              </EmptyState>
            </div>
          )}
          <StatStrip items={[
            { label: 'Gut score', value: o.gutScore?.score ?? '-', sub: o.gutScore?.category ?? 'Needs 3+ days of records' },
            { label: `Meals, last ${days} days`, value: o.counts.meals, sub: o.mealScore.average != null ? `Average meal score ${o.mealScore.average}` : 'No meal scores yet' },
            { label: `Symptoms, last ${days} days`, value: o.counts.symptoms, sub: o.frequentSymptoms[0] ? `Most often ${symptomLabel(o.frequentSymptoms[0].type).toLowerCase()}` : 'None recorded' },
            { label: 'Water today', value: `${o.hydration.todayMl} ml`, sub: `Goal ${o.hydration.goalMl} ml` },
            { label: 'Average sleep', value: o.sleep.averageHours != null ? `${o.sleep.averageHours} h` : '-', sub: `Last ${days} days` },
            { label: 'Plants this week', value: `${o.plantsThisWeek.count}`, sub: `Aim for ${o.plantsThisWeek.target} different plants` },
          ]} />

          <div className="mt-8 grid gap-8 lg:grid-cols-[1.6fr_1fr]">
            <div className="min-w-0 space-y-8">
              <GutScorePanel score={o.gutScore} />
              {analytics.data && analytics.data.series.some((d: any) => d.severity || d.sleepHours) && (
                <ChartFrame title={`Symptoms and sleep, last ${days} days`} summary="Daily symptom severity and hours of sleep" rows={analytics.data.series} columns={[{ key: 'day', label: 'Day' }, { key: 'severity', label: 'Symptom severity' }, { key: 'sleepHours', label: 'Sleep (h)' }]}>
                  <TrendChart data={analytics.data.series} series={[{ key: 'severity', label: 'Symptom severity (total)' }, { key: 'sleepHours', label: 'Sleep (hours)', axis: 'right', dashed: true }]} />
                </ChartFrame>
              )}
              <Section title="Logging calendar" description="Each square is a day. Regular logging is what makes the patterns reliable.">
                <LoggingCalendar />
              </Section>
              {o.gutScore?.score != null && (
                <Section title="Suggestions from your score">
                  <ul className="space-y-2 text-sm">
                    {(o.gutScore.recommendations ?? []).length
                      ? o.gutScore.recommendations.map((r: string) => <li key={r} className="border-l-2 border-warn/60 pl-3">{r}</li>)
                      : <li className="text-muted">Every factor is in a good range this week.</li>}
                  </ul>
                </Section>
              )}
              {o.insights.length > 0 && (
                <Section title="Saved insights" actions={<Link to="/app/gut-twin" className="text-sm text-secondary hover:underline">Digital Gut Twin</Link>}>
                  <ul className="space-y-2 text-sm">{o.insights.map((i: any) => <li key={i._id} className="border-l-2 border-secondary/50 pl-3">{i.description}</li>)}</ul>
                </Section>
              )}
            </div>

            <aside className="min-w-0 space-y-8">
              <Section title="Recent activity">
                {activity.isLoading ? <LoadingBlock /> : activity.isError ? <ErrorBlock error={activity.error} onRetry={() => activity.refetch()} /> : activity.data?.length ? (
                  <ol className="relative space-y-3 border-l border-line pl-4">
                    {activity.data.slice(0, 10).map((a) => (
                      <li key={`${a.kind}-${a.id}`} className="relative text-sm">
                        <span className={`absolute -left-[1.32rem] top-1.5 h-2 w-2 rounded-full ${a.kind === 'symptom' ? 'bg-warn' : a.kind === 'meal' ? 'bg-secondary' : 'bg-muted'}`} />
                        <p className="text-ink">{a.title.charAt(0).toUpperCase() + a.title.slice(1)}</p>
                        <p className="num text-xs text-muted">{relativeDay(a.at)}, {fmtTime(a.at)}</p>
                      </li>
                    ))}
                  </ol>
                ) : <p className="text-sm text-muted">Nothing logged yet.</p>}
              </Section>
              {o.recentFoods.length > 0 && (
                <Section title="Recently eaten">
                  <p className="text-sm text-muted">{o.recentFoods.join(', ')}</p>
                </Section>
              )}
              {o.latestPredictions.length > 0 && (
                <Section title="Latest analyses" actions={<Link to="/app/ai" className="text-sm text-secondary hover:underline">All</Link>}>
                  <ul className="space-y-2 text-sm">
                    {o.latestPredictions.map((p: any) => (
                      <li key={p._id}><span className="font-medium">{p.predictionType.replace(/-/g, ' ')}</span> <span className="text-xs text-muted">{relativeDay(p.generatedAt)}, {p.method}</span></li>
                    ))}
                  </ul>
                </Section>
              )}
            </aside>
          </div>
        </>
      )}

      <Drawer open={quick === 'meal'} onClose={() => setQuick(null)} title="Log a meal">{quick === 'meal' && <MealForm close={() => setQuick(null)} />}</Drawer>
      <Drawer open={quick === 'symptom'} onClose={() => setQuick(null)} title="Log a symptom">{quick === 'symptom' && <SymptomForm close={() => setQuick(null)} />}</Drawer>
      <Drawer open={quick === 'sleep'} onClose={() => setQuick(null)} title="Log sleep">{quick === 'sleep' && <SleepForm close={() => setQuick(null)} />}</Drawer>
      <Drawer open={quick === 'mood'} onClose={() => setQuick(null)} title="Log mood and stress">{quick === 'mood' && <MoodForm close={() => setQuick(null)} />}</Drawer>
    </>
  );
}
