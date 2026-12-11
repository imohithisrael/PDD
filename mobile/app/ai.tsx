import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { ChartCard, LineChart, lineLegend } from '../src/components/charts';
import { Btn, Bullets, Confirm, Disclaimer, EmptyState, ErrorBlock, Field, IconBtn, Loading, Pager, Panel, Row, Screen, Section, Select, T, Tabs } from '../src/components/ui';
import { FoodAssocList, Level, ModelResult, SevereNote, Sufficiency } from '../src/features/aiResult';
import { del, errorMessage, get, getWithMeta, post } from '../src/lib/api';
import { useRefreshAfterChange } from '../src/lib/data';
import { fmtDateTime, sentence } from '../src/lib/format';
import { useTheme } from '../src/lib/theme';
import { useToast } from '../src/lib/toast';
import type { Meal } from '../src/lib/types';

function useRun(path: string, body: () => unknown = () => ({})) {
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: () => post(path, body()),
    onSuccess: (r) => { notify(`${r.message}. Saved to your history.`); refresh(); },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
}

function Digestion() {
  const meals = useQuery({ queryKey: ['meals', 'for-analysis'], queryFn: () => get<Meal[]>('/meals', { limit: 15 }) });
  const [mealId, setMealId] = useState('');
  const run = useRun('/ai/digestion-analysis', () => (mealId ? { mealId } : {}));
  const d: any = run.data?.data;
  return (
    <View>
      <T tone="muted" size={14} style={{ marginBottom: 12 }}>Pick a logged meal. The digestion classifier (Random Forest) and the rule check look at the foods, the time, your sleep and stress around it, and your recent symptoms.</T>
      <Field label="Meal to analyse">
        <Select label="Meal to analyse" value={mealId} onChange={setMealId}
          options={[{ value: '', label: 'Most recent meal' }, ...(meals.data ?? []).map((m) => ({ value: m._id, label: m.foodItems.map((f) => f.name).join(', '), sub: fmtDateTime(m.mealTime) }))]} />
      </Field>
      <Btn label={run.isPending ? 'Analysing' : 'Analyse meal'} busy={run.isPending} onPress={() => run.mutate()} />
      {d && (
        <View style={{ marginTop: 18 }}>
          <T size={14} style={{ marginBottom: 10 }}>Meal: {fmtDateTime(d.mealTime)}, {d.foods.join(', ')}</T>
          <Sufficiency s={d.dataSufficiency} />
          {d.assumptions?.length > 0 && <View style={{ marginBottom: 12 }}><Bullets items={d.assumptions} /></View>}
          <ModelResult title="Digestion comfort" result={d} />
          <T size={14}>{d.explanation}</T>
        </View>
      )}
    </View>
  );
}

function Bloating() {
  const run = useRun('/ai/bloating-analysis');
  const d: any = run.data?.data;
  return (
    <View>
      <T tone="muted" size={14} style={{ marginBottom: 12 }}>Looks at the last 90 days: which foods were followed by bloating within 4 hours, and whether eating speed, portion size, stress or short sleep made bloating more common.</T>
      <Btn label={run.isPending ? 'Looking through your records' : 'Find possible bloating triggers'} busy={run.isPending} onPress={() => run.mutate()} />
      {d && (
        <View style={{ marginTop: 18 }}>
          <SevereNote text={d.severeSymptomNote} />
          <Sufficiency s={d.foodAssociations.dataSufficiency} />
          <Section title="Foods" style={{ marginTop: 8 }}><FoodAssocList foods={d.foodAssociations.foods} /></Section>
          <Section title="Habits around the meal">
            <View style={{ gap: 10 }}>
              {d.contextFactors.map((x: any) => (
                <Panel key={x.factor} pad={12}>
                  <T size={14} weight="600">{x.factor}</T>
                  {x.available
                    ? <T size={13} mono style={{ marginTop: 4 }}>{x.groupA.label}: {Math.round(x.groupA.rate * 100)}% of {x.groupA.meals} meals{'\n'}{x.groupB.label}: {Math.round(x.groupB.rate * 100)}% of {x.groupB.meals} meals</T>
                    : <T tone="muted" size={13} style={{ marginTop: 4 }}>{x.note}</T>}
                </Panel>
              ))}
            </View>
          </Section>
          <T tone="muted" size={12} style={{ marginTop: 12 }}>{d.foodAssociations.method} Patterns are associations in your records and can be chance, especially with few meals.</T>
        </View>
      )}
    </View>
  );
}

function Ibs() {
  const { c } = useTheme();
  const run = useRun('/ai/ibs-risk-explorer');
  const d: any = run.data?.data;
  const series = [{ key: 'indicator', label: 'Indicator (0-100)' }, { key: 'nextDaySymptomBurden', label: 'Next-day symptom load', axis: 'right' as const, dashed: true }];
  return (
    <View>
      <T tone="muted" size={14} style={{ marginBottom: 12 }}>An experimental indicator that adds up points from the last three days: recent symptoms, stress, short sleep, stool pattern and spicy, fried, fatty or legume meals. It does not predict medically confirmed IBS flares.</T>
      <Btn label={run.isPending ? 'Calculating' : 'Calculate indicator'} busy={run.isPending} onPress={() => run.mutate()} />
      {d && !d.available && <View style={{ marginTop: 18 }}><EmptyState title="Not enough records yet">{d.dataSufficiency.note}</EmptyState></View>}
      {d?.available && (
        <View style={{ marginTop: 18 }}>
          <SevereNote text={d.severeSymptomNote} />
          <Sufficiency s={d.dataSufficiency} />
          <Panel style={{ marginBottom: 14 }}>
            <T tone="muted" size={12}>Latest ({d.latest.day}, {d.rulesVersion})</T>
            <Row gap={8} style={{ alignItems: 'baseline' }}><T size={28} weight="700" mono>{d.latest.indicator}</T><Level v={d.latest.level} /></Row>
            {d.latest.contributingFactors.map((f: any) => <Row key={f.label} style={{ justifyContent: 'space-between', marginTop: 4 }}><T size={13}>{f.label}</T><T tone="muted" size={13} mono>{f.points}</T></Row>)}
          </Panel>
          <ChartCard title="Indicator over time" summary="Daily experimental symptom-pattern indicator" legend={lineLegend(series, c)}><LineChart data={d.timeline} series={series} /></ChartCard>
          <Section title="Did it line up with your own bad days?" style={{ marginTop: 8 }}>
            <T size={14}>{d.historicalComparison.available ? `${d.historicalComparison.note} Average indicator before symptomatic days: ${d.historicalComparison.meanIndicatorBeforeSymptomaticDays}. Before other days: ${d.historicalComparison.meanIndicatorBeforeOtherDays}.` : d.historicalComparison.note}</T>
          </Section>
          <View style={{ marginTop: 14 }}><Bullets items={d.limitations} /></View>
        </View>
      )}
    </View>
  );
}

const TYPES = ['', 'food-reaction', 'digestion-analysis', 'bloating-analysis', 'ibs-risk', 'personalised-insights'];

function History() {
  const { c } = useTheme();
  const [page, setPage] = useState(1);
  const [type, setType] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const q = useQuery({ queryKey: ['predictions', page, type], queryFn: () => getWithMeta<any[]>('/ai/predictions/history', { page, type: type || undefined }) });
  const remove = useMutation({ mutationFn: (id: string) => del(`/ai/predictions/${id}`), onSuccess: () => { notify('Prediction deleted'); setDeleting(null); refresh(); }, onError: (e) => notify(errorMessage(e), 'error') });
  return (
    <View>
      <View style={{ marginBottom: 12 }}>
        <Select label="Filter by analysis type" value={type} onChange={(v) => { setType(v); setPage(1); }} options={TYPES.map((t) => ({ value: t, label: t ? sentence(t) : 'All analyses' }))} />
      </View>
      {q.isLoading ? <Loading /> : q.isError ? <ErrorBlock error={q.error} onRetry={() => q.refetch()} /> : !q.data?.data.length ? <EmptyState title="No saved analyses yet">Run the simulator or one of the analyses and it will be saved here.</EmptyState> : (
        <Panel pad={0}>
          {q.data.data.map((p, i) => (
            <View key={p._id} style={{ borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
              <Row style={{ paddingLeft: 12, paddingRight: 4, paddingVertical: 10 }}>
                <Pressable style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }} onPress={() => setOpen(open === p._id ? null : p._id)} accessibilityRole="button" accessibilityState={{ expanded: open === p._id }}>
                  <Ionicons name={open === p._id ? 'chevron-up' : 'chevron-down'} size={16} color={c.muted} />
                  <View style={{ flex: 1 }}>
                    <T size={14} weight="500">{sentence(p.predictionType)}</T>
                    <T tone="muted" size={12}>{fmtDateTime(p.generatedAt)}, {p.method}, {p.modelVersion}</T>
                  </View>
                  {p.output?.reaction?.ruleBased && <Level v={p.output.reaction.ruleBased.level} size={14} />}
                  {p.output?.ruleBased && <Level v={p.output.ruleBased.level} size={14} />}
                </Pressable>
                <IconBtn icon="trash-outline" tone="danger" label="Delete this saved analysis" onPress={() => setDeleting(p._id)} />
              </Row>
              {open === p._id && (
                <View style={{ backgroundColor: c.sunken, padding: 12, gap: 6 }}>
                  {p.output?.meal && <T size={13}>Meal: {p.output.meal.map((m: any) => `${m.name} x${m.servings}`).join(', ')}</T>}
                  {p.output?.reaction?.explanation && <T size={13}>{p.output.reaction.explanation}</T>}
                  {p.output?.explanation && <T size={13}>{p.output.explanation}</T>}
                  {p.output?.foodAssociations && <T size={13}>{p.output.foodAssociations.foods.filter((f: any) => f.badge === 'trigger').map((f: any) => f.label).join(', ') || 'No likely trigger foods'} at the time.</T>}
                  {p.output?.latest && <T size={13}>Indicator {p.output.latest.indicator} ({p.output.latest.level}) on {p.output.latest.day}.</T>}
                  <T tone="muted" size={12}>Inputs and full output are stored with this record.</T>
                </View>
              )}
            </View>
          ))}
        </Panel>
      )}
      <Pager page={page} pages={q.data?.meta?.pagination?.pages ?? 1} onPage={setPage} />
      <Confirm open={!!deleting} title="Delete this saved analysis?" onCancel={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting)} busy={remove.isPending}>Your records are not affected.</Confirm>
    </View>
  );
}

export default function AiCentre() {
  const [tab, setTab] = useState<'digestion' | 'bloating' | 'ibs' | 'history'>('digestion');
  return (
    <Screen title="AI centre" intro="Analyses of your saved records. Each one says whether it came from a trained model, written rules or statistics, and how much data it had.">
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'digestion', label: 'Digestion' }, { value: 'bloating', label: 'Bloating triggers' }, { value: 'ibs', label: 'IBS pattern explorer' }, { value: 'history', label: 'History' }]} />
      {tab === 'digestion' && <Digestion />}
      {tab === 'bloating' && <Bloating />}
      {tab === 'ibs' && <Ibs />}
      {tab === 'history' && <History />}
      {tab !== 'history' && <Disclaimer />}
    </Screen>
  );
}
