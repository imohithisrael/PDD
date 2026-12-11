import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { ChartCard, LineChart, lineLegend } from '../../src/components/charts';
import { Btn, EmptyState, ErrorBlock, Loading, Meter, Panel, Row, Screen, Section, Sheet, StatGrid, T } from '../../src/components/ui';
import { MealForm, MoodForm, SleepForm, SymptomForm } from '../../src/features/forms';
import { LoggingCalendar, NotificationList, QuickWater, RangePicker } from '../../src/features/widgets';
import { errorMessage, get, post } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth';
import { useRefreshAfterChange } from '../../src/lib/data';
import { fmtTime, relativeDay, symptomLabel } from '../../src/lib/format';
import { useTheme } from '../../src/lib/theme';
import { useToast } from '../../src/lib/toast';

type Quick = 'meal' | 'symptom' | 'sleep' | 'mood' | null;

function GutScorePanel({ score }: { score: any }) {
  const router = useRouter();
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const recalc = useMutation({
    mutationFn: () => post('/gut-score/calculate'),
    onSuccess: (r: any) => { notify(r.data.score == null ? 'Not enough data yet to give a score' : `Gut score updated: ${r.data.score}`); refresh(); },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  return (
    <Panel>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <T tone="muted" size={13}>Gut score (experimental wellness indicator)</T>
          {score?.score != null ? (
            <Row gap={8} style={{ alignItems: 'baseline', marginTop: 2 }}>
              <T size={40} weight="700" tone="primary" mono style={{ lineHeight: 46 }}>{score.score}</T>
              <T tone="muted" size={14}>/ 100, {score.category}</T>
            </Row>
          ) : <T size={18} weight="500" style={{ marginTop: 4 }}>Not enough data yet</T>}
        </View>
        <Btn small variant="quiet" icon="refresh" label="Recalculate" busy={recalc.isPending} onPress={() => recalc.mutate()} />
      </Row>
      {score?.factors ? (
        <View style={{ marginTop: 14, gap: 9 }}>
          {score.factors.map((f: any) => (
            <View key={f.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <T size={13} style={{ width: 104 }} numberOfLines={1}>{f.label}</T>
              {f.value == null ? <T tone="muted" size={12} style={{ flex: 1 }}>{f.detail}</T> : <Meter value={f.points} max={f.weight} label={`${f.label}: ${f.points} of ${f.weight}`} tone={f.value < 0.5 ? 'warn' : 'secondary'} />}
              <T tone="muted" size={12} mono numberOfLines={1} style={{ width: 62, textAlign: 'right' }}>{f.value == null ? '' : `${f.points}/${f.weight}`}</T>
            </View>
          ))}
        </View>
      ) : <T tone="muted" size={14} style={{ marginTop: 8 }}>Record meals, sleep, water, stress and symptoms for three or more days. The score then updates every time you add a record.</T>}
      <T tone="muted" size={12} style={{ marginTop: 12 }}>Version {score?.version ?? 'v1.0'}. Built from your last 7 days. It is not a clinical score.</T>
      <Btn small variant="ghost" label="How it is calculated" onPress={() => router.push('/model-card')} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} />
    </Panel>
  );
}

export default function Today() {
  const { c } = useTheme();
  const router = useRouter();
  const { user, preferences } = useAuth();
  const [days, setDays] = useState<number>(preferences?.dashboardPreferences?.defaultRangeDays ?? 7);
  const [quick, setQuick] = useState<Quick>(null);
  const overview = useQuery({ queryKey: ['overview', days], queryFn: () => get('/dashboard/overview', { days }) });
  const activity = useQuery({ queryKey: ['recent-activity'], queryFn: () => get<any[]>('/dashboard/recent-activity') });
  const analytics = useQuery({ queryKey: ['analytics', days], queryFn: () => get('/dashboard/analytics', { days }) });
  const o: any = overview.data;
  const isNew = o && o.counts.meals === 0 && o.counts.symptoms === 0 && o.counts.waterEntries === 0;
  const refetchAll = () => { overview.refetch(); activity.refetch(); analytics.refetch(); };
  const close = () => setQuick(null);
  const trend = [{ key: 'severity', label: 'Symptom severity (total)' }, { key: 'sleepHours', label: 'Sleep (hours)', axis: 'right' as const, dashed: true }];

  return (
    <Screen title="Today" onRefresh={refetchAll} refreshing={overview.isRefetching}>
      <T size={24} weight="700">Hello, {user?.name.split(' ')[0]}</T>
      <T tone="muted" size={14}>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</T>
      {user?.isDemo ? (
        <View style={{ marginTop: 12, padding: 12, borderRadius: 8, backgroundColor: c.accent }}>
          <T size={13}>
            {user.demoKind === 'sandbox'
              ? `This is your private demo with 90 days of synthetic records. Change anything you like; it deletes itself on ${new Date(user.demoExpiresAt ?? Date.now()).toLocaleString('en-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.`
              : 'This is the shared demo account, filled with synthetic records. It is rebuilt once a day.'}
          </T>
        </View>
      ) : null}

      <Row wrap style={{ marginTop: 16 }}>
        <Btn icon="restaurant-outline" label="Log a meal" onPress={() => setQuick('meal')} />
        <Btn variant="quiet" icon="pulse-outline" label="Symptom" onPress={() => setQuick('symptom')} />
        <Btn variant="quiet" icon="moon-outline" label="Sleep" onPress={() => setQuick('sleep')} />
        <Btn variant="quiet" icon="happy-outline" label="Mood and stress" onPress={() => setQuick('mood')} />
      </Row>
      <View style={{ marginTop: 10, marginBottom: 16 }}><QuickWater /></View>

      <NotificationList />
      <RangePicker value={days} onChange={setDays} />
      <View style={{ height: 14 }} />

      {overview.isLoading ? <Loading /> : overview.isError ? <ErrorBlock error={overview.error} onRetry={() => overview.refetch()} /> : o && (
        <>
          {isNew && (
            <View style={{ marginBottom: 16 }}>
              <EmptyState title="Your dashboard fills in as you log" picture="idli" action={<Btn label="Log your first meal" onPress={() => setQuick('meal')} />}>
                Start with what you ate today. After a few days of meals, water, sleep and symptoms, the gut score and pattern screens switch on.
              </EmptyState>
            </View>
          )}
          <StatGrid items={[
            { label: 'Gut score', value: o.gutScore?.score ?? '-', sub: o.gutScore?.category ?? 'Needs 3+ days of records' },
            { label: `Meals, last ${days} days`, value: o.counts.meals, sub: o.mealScore.average != null ? `Average meal score ${o.mealScore.average}` : 'No meal scores yet' },
            { label: `Symptoms, last ${days} days`, value: o.counts.symptoms, sub: o.frequentSymptoms[0] ? `Most often ${symptomLabel(o.frequentSymptoms[0].type).toLowerCase()}` : 'None recorded' },
            { label: 'Water today', value: `${o.hydration.todayMl} ml`, sub: `Goal ${o.hydration.goalMl} ml` },
            { label: 'Average sleep', value: o.sleep.averageHours != null ? `${o.sleep.averageHours} h` : '-', sub: `Last ${days} days` },
            { label: 'Plants this week', value: `${o.plantsThisWeek.count}`, sub: `Aim for ${o.plantsThisWeek.target} different plants` },
          ]} />

          <View style={{ marginTop: 20 }}><GutScorePanel score={o.gutScore} /></View>

          {analytics.data && (analytics.data as any).series.some((d: any) => d.severity || d.sleepHours) ? (
            <View style={{ marginTop: 20 }}>
              <ChartCard title={`Symptoms and sleep, last ${days} days`} summary="Daily symptom severity and hours of sleep" legend={lineLegend(trend, c)}>
                <LineChart data={(analytics.data as any).series} series={trend} />
              </ChartCard>
            </View>
          ) : null}

          <Section title="Logging calendar" description="Each square is a day. Regular logging is what makes the patterns reliable.">
            <LoggingCalendar />
          </Section>

          {o.gutScore?.score != null && (
            <Section title="Suggestions from your score">
              {(o.gutScore.recommendations ?? []).length
                ? o.gutScore.recommendations.map((r: string) => <View key={r} style={{ borderLeftWidth: 2, borderColor: c.warn, paddingLeft: 10, marginBottom: 8 }}><T size={14}>{r}</T></View>)
                : <T tone="muted" size={14}>Every factor is in a good range this week.</T>}
            </Section>
          )}

          {o.insights.length > 0 && (
            <Section title="Saved insights" right={<Btn small variant="ghost" label="Digital Gut Twin" onPress={() => router.push('/gut-twin')} />}>
              {o.insights.map((i: any) => <View key={i._id} style={{ borderLeftWidth: 2, borderColor: c.secondary, paddingLeft: 10, marginBottom: 8 }}><T size={14}>{i.description}</T></View>)}
            </Section>
          )}

          <Section title="Recent activity">
            {activity.isLoading ? <Loading /> : activity.isError ? <ErrorBlock error={activity.error} onRetry={() => activity.refetch()} /> : activity.data?.length ? (
              <View style={{ borderLeftWidth: 1, borderColor: c.line, paddingLeft: 14, gap: 10 }}>
                {activity.data.slice(0, 10).map((a) => (
                  <View key={`${a.kind}-${a.id}`}>
                    <View style={{ position: 'absolute', left: -18, top: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: a.kind === 'symptom' ? c.warn : a.kind === 'meal' ? c.secondary : c.muted }} />
                    <T size={14}>{a.title.charAt(0).toUpperCase() + a.title.slice(1)}</T>
                    <T tone="muted" size={12} mono>{relativeDay(a.at)}, {fmtTime(a.at)}</T>
                  </View>
                ))}
              </View>
            ) : <T tone="muted" size={14}>Nothing logged yet.</T>}
          </Section>

          {o.recentFoods.length > 0 && <Section title="Recently eaten"><T tone="muted" size={14}>{o.recentFoods.join(', ')}</T></Section>}

          {o.latestPredictions.length > 0 && (
            <Section title="Latest analyses" right={<Btn small variant="ghost" label="All" onPress={() => router.push('/ai')} />}>
              {o.latestPredictions.map((p: any) => (
                <T key={p._id} size={14} style={{ marginBottom: 4 }}>{p.predictionType.replace(/-/g, ' ')} <T tone="muted" size={12}>{relativeDay(p.generatedAt)}, {p.method}</T></T>
              ))}
            </Section>
          )}
        </>
      )}

      <Sheet open={quick === 'meal'} onClose={close} title="Log a meal">{quick === 'meal' && <MealForm close={close} />}</Sheet>
      <Sheet open={quick === 'symptom'} onClose={close} title="Log a symptom">{quick === 'symptom' && <SymptomForm close={close} />}</Sheet>
      <Sheet open={quick === 'sleep'} onClose={close} title="Log sleep">{quick === 'sleep' && <SleepForm close={close} />}</Sheet>
      <Sheet open={quick === 'mood'} onClose={close} title="Log mood and stress">{quick === 'mood' && <MoodForm close={close} />}</Sheet>
    </Screen>
  );
}
