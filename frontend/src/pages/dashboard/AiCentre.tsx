import { useMutation, useQuery } from '@tanstack/react-query';
import { ChevronDown, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ChartFrame, TrendChart } from '../../components/charts/Charts';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Disclaimer, SevereNote } from '../../components/common/Disclaimer';
import { PersonalBadge } from '../../components/common/FoodChip';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { Pagination } from '../../components/common/Pagination';
import { EmptyState, ErrorBlock, LoadingBlock } from '../../components/common/States';
import { Tabs } from '../../components/common/Tabs';
import { useToast } from '../../context/ToastContext';
import { Level, ModelResult, Sufficiency } from '../../features/aiResult';
import { useRefreshAfterChange } from '../../hooks/useData';
import { del, errorMessage, get, getWithMeta, post } from '../../services/api';
import type { Meal } from '../../types';
import { fmtDateTime, sentence } from '../../utils/format';

function useRun(path: string, body: () => unknown = () => ({})) {
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: () => post(path, body()),
    onSuccess: (r) => { notify(`${r.message}. Saved to your history.`); refresh(); },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
}

function FoodAssocTable({ foods }: { foods: any[] }) {
  const rows = foods.filter((f) => f.exposures >= 2);
  if (!rows.length) return <p className="text-sm text-muted">No food has been eaten at least twice in this period.</p>;
  return (
    <div className="overflow-x-auto rounded-md border border-line bg-surface">
      <table className="w-full min-w-[600px] text-sm">
        <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="px-3 py-2 font-medium">Food</th><th className="px-3 py-2 text-right font-medium">Eaten</th><th className="px-3 py-2 text-right font-medium">Followed by symptom</th><th className="px-3 py-2 text-right font-medium">Other meals</th><th className="px-3 py-2 text-right font-medium">Typical delay</th><th className="px-3 py-2 font-medium">Evidence</th></tr></thead>
        <tbody className="num">
          {rows.map((f) => (
            <tr key={f.key} className="border-b border-line/60 last:border-0">
              <td className="px-3 py-2 font-sans">{f.label} <span className="ml-1"><PersonalBadge badge={f.badge} small /></span></td>
              <td className="px-3 py-2 text-right">{f.exposures}</td>
              <td className="px-3 py-2 text-right">{f.reactions} ({Math.round(f.reactionRate * 100)}%)</td>
              <td className="px-3 py-2 text-right text-muted">{f.baselineRate == null ? '-' : `${Math.round(f.baselineRate * 100)}%`}</td>
              <td className="px-3 py-2 text-right text-muted">{f.medianHoursToSymptom == null ? '-' : `${f.medianHoursToSymptom} h`}</td>
              <td className="px-3 py-2 font-sans">{sentence(f.patternStrength)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Digestion() {
  const meals = useQuery({ queryKey: ['meals', 'for-analysis'], queryFn: () => get<Meal[]>('/meals', { limit: 15 }) });
  const [mealId, setMealId] = useState('');
  const run = useRun('/ai/digestion-analysis', () => (mealId ? { mealId } : {}));
  const d: any = run.data?.data;
  return (
    <div className="space-y-5">
      <p className="max-w-prose text-sm text-muted">Pick a logged meal. The digestion classifier (Random Forest) and the rule check look at the foods, the time, your sleep and stress around it, and your recent symptoms.</p>
      <div className="flex flex-wrap gap-2">
        <select className="input max-w-md" value={mealId} onChange={(e) => setMealId(e.target.value)} aria-label="Meal to analyse">
          <option value="">Most recent meal</option>
          {meals.data?.map((m) => <option key={m._id} value={m._id}>{fmtDateTime(m.mealTime)}: {m.foodItems.map((f) => f.name).join(', ')}</option>)}
        </select>
        <button className="btn-primary" onClick={() => run.mutate()} disabled={run.isPending}>{run.isPending ? 'Analysing' : 'Analyse meal'}</button>
      </div>
      {d && (
        <>
          <p className="text-sm">Meal: {fmtDateTime(d.mealTime)}, {d.foods.join(', ')}</p>
          <Sufficiency s={d.dataSufficiency} />
          {d.assumptions?.length > 0 && <ul className="list-disc pl-5 text-sm text-muted">{d.assumptions.map((a: string) => <li key={a}>{a}</li>)}</ul>}
          <ModelResult title="Digestion comfort" result={d} />
          <p className="text-sm">{d.explanation}</p>
        </>
      )}
    </div>
  );
}

function Bloating() {
  const run = useRun('/ai/bloating-analysis');
  const d: any = run.data?.data;
  return (
    <div className="space-y-5">
      <p className="max-w-prose text-sm text-muted">Looks at the last 90 days: which foods were followed by bloating within 4 hours, and whether eating speed, portion size, stress or short sleep made bloating more common.</p>
      <button className="btn-primary" onClick={() => run.mutate()} disabled={run.isPending}>{run.isPending ? 'Looking through your records' : 'Find possible bloating triggers'}</button>
      {d && (
        <>
          <SevereNote text={d.severeSymptomNote} />
          <Sufficiency s={d.foodAssociations.dataSufficiency} />
          <Section title="Foods">
            <FoodAssocTable foods={d.foodAssociations.foods} />
          </Section>
          <Section title="Habits around the meal">
            <div className="grid gap-3 sm:grid-cols-2">
              {d.contextFactors.map((c: any) => (
                <div key={c.factor} className="panel p-4 text-sm">
                  <p className="font-medium">{c.factor}</p>
                  {c.available ? (
                    <p className="num mt-1">{c.groupA.label}: {Math.round(c.groupA.rate * 100)}% of {c.groupA.meals} meals<br />{c.groupB.label}: {Math.round(c.groupB.rate * 100)}% of {c.groupB.meals} meals</p>
                  ) : <p className="mt-1 text-muted">{c.note}</p>}
                </div>
              ))}
            </div>
          </Section>
          <p className="text-xs text-muted">{d.foodAssociations.method} Patterns are associations in your records and can be chance, especially with few meals.</p>
        </>
      )}
    </div>
  );
}

function Ibs() {
  const run = useRun('/ai/ibs-risk-explorer');
  const d: any = run.data?.data;
  return (
    <div className="space-y-5">
      <p className="max-w-prose text-sm text-muted">An experimental indicator that adds up points from the last three days: recent symptoms, stress, short sleep, stool pattern and spicy, fried, fatty or legume meals. It does not predict medically confirmed IBS flares.</p>
      <button className="btn-primary" onClick={() => run.mutate()} disabled={run.isPending}>{run.isPending ? 'Calculating' : 'Calculate indicator'}</button>
      {d && !d.available && <EmptyState title="Not enough records yet">{d.dataSufficiency.note}</EmptyState>}
      {d?.available && (
        <>
          <SevereNote text={d.severeSymptomNote} />
          <Sufficiency s={d.dataSufficiency} />
          <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
            <div className="panel p-4">
              <p className="text-xs text-muted">Latest ({d.latest.day}, {d.rulesVersion})</p>
              <p className="mt-1 text-2xl"><span className="num font-semibold">{d.latest.indicator}</span> <span className="text-base"><Level v={d.latest.level} /></span></p>
              <ul className="mt-3 space-y-1 text-sm">{d.latest.contributingFactors.map((f: any) => <li key={f.label} className="flex justify-between"><span>{f.label}</span><span className="num text-muted">{f.points}</span></li>)}</ul>
            </div>
            <ChartFrame title="Indicator over time" summary="Daily experimental symptom-pattern indicator" rows={d.timeline} columns={[{ key: 'day', label: 'Day' }, { key: 'indicator', label: 'Indicator' }, { key: 'level', label: 'Level' }]}>
              <TrendChart data={d.timeline} series={[{ key: 'indicator', label: 'Indicator (0-100)' }, { key: 'nextDaySymptomBurden', label: 'Next-day symptom load', axis: 'right', dashed: true }]} />
            </ChartFrame>
          </div>
          <Section title="Did it line up with your own bad days?">
            <p className="text-sm">{d.historicalComparison.available ? `${d.historicalComparison.note} Average indicator before symptomatic days: ${d.historicalComparison.meanIndicatorBeforeSymptomaticDays}. Before other days: ${d.historicalComparison.meanIndicatorBeforeOtherDays}.` : d.historicalComparison.note}</p>
          </Section>
          <ul className="list-disc pl-5 text-sm text-muted">{d.limitations.map((l: string) => <li key={l}>{l}</li>)}</ul>
        </>
      )}
    </div>
  );
}

const TYPES = ['', 'food-reaction', 'digestion-analysis', 'bloating-analysis', 'ibs-risk', 'personalised-insights'];

function History() {
  const [page, setPage] = useState(1);
  const [type, setType] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const q = useQuery({ queryKey: ['predictions', page, type], queryFn: () => getWithMeta<any[]>('/ai/predictions/history', { page, type: type || undefined }) });
  const remove = useMutation({ mutationFn: (id: string) => del(`/ai/predictions/${id}`), onSuccess: () => { notify('Prediction deleted'); setDeleting(null); refresh(); }, onError: (e) => notify(errorMessage(e), 'error') });
  return (
    <div>
      <select className="input mb-4 max-w-xs" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label="Filter by analysis type">
        {TYPES.map((t) => <option key={t} value={t}>{t ? sentence(t) : 'All analyses'}</option>)}
      </select>
      {q.isLoading ? <LoadingBlock /> : q.isError ? <ErrorBlock error={q.error} onRetry={() => q.refetch()} /> : !q.data?.data.length ? <EmptyState title="No saved analyses yet">Run the simulator or one of the analyses and it will be saved here.</EmptyState> : (
        <ul className="divide-y divide-line rounded-md border border-line bg-surface">
          {q.data.data.map((p) => (
            <li key={p._id}>
              <div className="flex items-center gap-3 px-4 py-3">
                <button className="flex flex-1 items-center gap-3 text-left" onClick={() => setOpen(open === p._id ? null : p._id)} aria-expanded={open === p._id}>
                  <ChevronDown className={`h-4 w-4 text-muted transition-transform ${open === p._id ? 'rotate-180' : ''}`} />
                  <span className="flex-1">
                    <span className="text-sm font-medium">{sentence(p.predictionType)}</span>
                    <span className="block text-xs text-muted">{fmtDateTime(p.generatedAt)}, {p.method}, {p.modelVersion}</span>
                  </span>
                  {p.output?.reaction?.ruleBased && <span className="text-sm"><Level v={p.output.reaction.ruleBased.level} /></span>}
                  {p.output?.ruleBased && <span className="text-sm"><Level v={p.output.ruleBased.level} /></span>}
                </button>
                <button className="btn-ghost p-1.5 text-danger" aria-label="Delete this saved analysis" onClick={() => setDeleting(p._id)}><Trash2 className="h-4 w-4" /></button>
              </div>
              {open === p._id && (
                <div className="space-y-2 border-t border-line bg-sunken/50 px-4 py-3 text-sm">
                  {p.output?.meal && <p>Meal: {p.output.meal.map((m: any) => `${m.name} x${m.servings}`).join(', ')}</p>}
                  {p.output?.reaction?.explanation && <p>{p.output.reaction.explanation}</p>}
                  {p.output?.explanation && <p>{p.output.explanation}</p>}
                  {p.output?.foodAssociations && <p>{p.output.foodAssociations.foods.filter((f: any) => f.badge === 'trigger').map((f: any) => f.label).join(', ') || 'No likely trigger foods'} at the time.</p>}
                  {p.output?.latest && <p>Indicator {p.output.latest.indicator} ({p.output.latest.level}) on {p.output.latest.day}.</p>}
                  <p className="text-xs text-muted">Inputs and full output are stored with this record.</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pagination meta={q.data?.meta?.pagination} onPage={setPage} />
      <ConfirmDialog open={!!deleting} title="Delete this saved analysis?" onCancel={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting)} busy={remove.isPending}>Your records are not affected.</ConfirmDialog>
    </div>
  );
}

export default function AiCentre() {
  const [tab, setTab] = useState<'digestion' | 'bloating' | 'ibs' | 'history'>('digestion');
  return (
    <>
      <PageHeader title="AI centre" description="Analyses of your saved records. Each one says whether it came from a trained model, written rules or statistics, and how much data it had." />
      <Tabs label="Analysis" value={tab} onChange={setTab} tabs={[{ value: 'digestion', label: 'Digestion analysis' }, { value: 'bloating', label: 'Bloating triggers' }, { value: 'ibs', label: 'IBS pattern explorer' }, { value: 'history', label: 'Prediction history' }]} />
      {tab === 'digestion' && <Digestion />}
      {tab === 'bloating' && <Bloating />}
      {tab === 'ibs' && <Ibs />}
      {tab === 'history' && <History />}
      {tab !== 'history' && <div className="mt-8"><Disclaimer /></div>}
    </>
  );
}

export { FoodAssocTable };
