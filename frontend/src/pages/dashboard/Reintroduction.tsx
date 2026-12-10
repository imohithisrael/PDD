import { useMutation, useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { FodmapLightDots } from '../../components/common/FoodChip';
import { FoodImageById } from '../../components/common/FoodImage';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { ErrorBlock, LoadingBlock } from '../../components/common/States';
import { Field, ScalePicker } from '../../components/forms/Field';
import { useToast } from '../../context/ToastContext';
import { useFoods, useRefreshAfterChange } from '../../hooks/useData';
import { del, errorMessage, get, post } from '../../services/api';
import { fmtDate, fmtDateTime, fromLocalInput, sentence, toLocalInput } from '../../utils/format';

const VERDICT: Record<string, string> = { tolerated: 'Tolerated', 'tolerated-small-amounts': 'Tolerated in small amounts', 'not-tolerated': 'Not tolerated for now' };

function ActiveChallenge({ c }: { c: any }) {
  const next = c.days.find((d: any) => d.symptomScore == null);
  const [score, setScore] = useState<number | undefined>();
  const [time, setTime] = useState(toLocalInput());
  const [notes, setNotes] = useState('');
  const [stopping, setStopping] = useState(false);
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const log = useMutation({
    mutationFn: () => post(`/challenges/${c._id}/days`, { day: next.day, eatenAt: fromLocalInput(time), symptomScore: score, notes: notes || undefined }),
    onSuccess: (r) => { notify(r.message); setScore(undefined); setNotes(''); refresh(); },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  const stop = useMutation({ mutationFn: () => post(`/challenges/${c._id}/stop`), onSuccess: () => { notify('Challenge stopped'); setStopping(false); refresh(); }, onError: (e) => notify(errorMessage(e), 'error') });
  return (
    <div className="panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-3 text-lg font-semibold"><FoodImageById foodId={c.foodId} size="md" /> Testing {c.foodName}</p>
        <p className="text-sm text-muted">Started {fmtDate(c.startDate)}</p>
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-3">
        {c.days.map((d: any) => (
          <li key={d.day} className={`rounded border px-3 py-2.5 text-sm ${d.symptomScore != null ? 'border-good/40 bg-good/10' : d.day === next?.day ? 'border-secondary bg-secondary/5' : 'border-line'}`}>
            <p className="flex items-center justify-between font-medium">Day {d.day} {d.symptomScore != null && <Check className="h-4 w-4 text-good" />}</p>
            <p className="num text-muted">{d.servings} serving</p>
            {d.symptomScore != null && <p className="num text-xs">Symptoms {d.symptomScore}/10</p>}
          </li>
        ))}
      </ol>
      {next && (
        <form className="mt-5 space-y-4 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); if (score != null) log.mutate(); }}>
          <p className="text-sm">Today: eat <span className="font-medium">{next.servings} serving of {c.foodName}</span> with an otherwise usual meal. Over the next few hours, note how you feel, then score it here.</p>
          <Field label={`How were your symptoms after day ${next.day}?`}><ScalePicker label="Symptom score" min={0} max={10} value={score} onChange={setScore} low="Felt fine" high="Very bad" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="When you ate it" htmlFor="ch-time"><input id="ch-time" type="datetime-local" className="input" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
            <Field label="Notes" htmlFor="ch-notes"><input id="ch-notes" className="input" value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} /></Field>
          </div>
          <div className="flex gap-2">
            <button className="btn-primary" disabled={score == null || log.isPending}>Save day {next.day}</button>
            <button type="button" className="btn-ghost" onClick={() => setStopping(true)}>Stop challenge</button>
          </div>
          <p className="text-xs text-muted">If symptoms reach 5 or more, the challenge ends early with a verdict. Wait until symptoms settle before testing another food.</p>
        </form>
      )}
      <ConfirmDialog open={stopping} title="Stop this challenge?" confirmLabel="Stop" onCancel={() => setStopping(false)} onConfirm={() => stop.mutate()} busy={stop.isPending}>It will be kept in your history without a verdict.</ConfirmDialog>
    </div>
  );
}

export default function Reintroduction() {
  const challenges = useQuery({ queryKey: ['challenges'], queryFn: () => get<any[]>('/challenges') });
  const foods = useFoods();
  const [foodId, setFoodId] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const start = useMutation({ mutationFn: () => post('/challenges', { foodId }), onSuccess: () => { notify('Challenge started'); setFoodId(''); refresh(); }, onError: (e) => notify(errorMessage(e), 'error') });
  const remove = useMutation({ mutationFn: (id: string) => del(`/challenges/${id}`), onSuccess: () => { notify('Challenge deleted'); setDeleting(null); refresh(); }, onError: (e) => notify(errorMessage(e), 'error') });
  const active = challenges.data?.find((c) => c.status === 'active');
  const past = challenges.data?.filter((c) => c.status !== 'active') ?? [];
  const candidates = (foods.data ?? []).filter((f) => f.fodmapLight !== 'green').sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <PageHeader title="Reintroduction challenge" description="Test one food over three days, with a half serving, then one, then one and a half. You score your symptoms each day and get a personal verdict." />
      {challenges.isLoading ? <LoadingBlock /> : challenges.isError ? <ErrorBlock error={challenges.error} onRetry={() => challenges.refetch()} /> : (
        <>
          {active ? <ActiveChallenge c={active} /> : (
            <div className="panel p-5">
              <p className="font-medium">Start a challenge</p>
              <p className="mt-1 max-w-prose text-sm text-muted">Pick a food you have been avoiding or are unsure about. Amber and red foods are listed, since green foods rarely need testing. Keep the rest of your meals steady during the three days.</p>
              <form className="mt-4 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (foodId) start.mutate(); }}>
                <select className="input max-w-xs" value={foodId} onChange={(e) => setFoodId(e.target.value)} aria-label="Food to test">
                  <option value="">Choose a food</option>
                  {candidates.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.fodmapLight})</option>)}
                </select>
                <button className="btn-primary" disabled={!foodId || start.isPending}>Start</button>
              </form>
            </div>
          )}
          <Section title="Past challenges" className="mt-8">
            {past.length ? (
              <ul className="divide-y divide-line rounded-md border border-line bg-surface">
                {past.map((c) => (
                  <li key={c._id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                    <FoodImageById foodId={c.foodId} size="sm" />
                    {foods.data && <FodmapLightDots light={foods.data.find((f) => f.id === c.foodId)?.fodmapLight ?? 'green'} />}
                    <span className="font-medium">{c.foodName}</span>
                    <span className={c.verdict === 'not-tolerated' ? 'text-danger' : c.verdict === 'tolerated' ? 'text-good' : 'text-ink'}>{c.verdict ? VERDICT[c.verdict] : sentence(c.status)}</span>
                    <span className="flex-1 text-muted">{c.verdictNote}</span>
                    <span className="text-xs text-muted">{c.completedAt ? fmtDateTime(c.completedAt) : ''}</span>
                    <button className="btn-ghost px-2 py-1 text-xs text-danger" onClick={() => setDeleting(c._id)}>Delete</button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">No finished challenges yet.</p>}
          </Section>
          <p className="text-xs text-muted">Modelled on the reintroduction step of the low-FODMAP approach developed at Monash University. A dietitian can tailor the foods and amounts to you. The verdict is a personal guide, not a test result.</p>
        </>
      )}
      <ConfirmDialog open={!!deleting} title="Delete this challenge?" onCancel={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting)} busy={remove.isPending}>This removes it from your history.</ConfirmDialog>
    </>
  );
}
