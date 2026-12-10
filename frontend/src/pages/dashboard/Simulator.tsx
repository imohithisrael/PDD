import { useMutation } from '@tanstack/react-query';
import { FlaskConical } from 'lucide-react';
import { useState } from 'react';
import { Disclaimer, SevereNote } from '../../components/common/Disclaimer';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { Field, Segmented } from '../../components/forms/Field';
import { FoodPicker, type PickedFood } from '../../components/forms/FoodPicker';
import { FoodImage, FoodImageById } from '../../components/common/FoodImage';
import { useToast } from '../../context/ToastContext';
import { ModelResult, Level, Sufficiency } from '../../features/aiResult';
import { useRefreshAfterChange } from '../../hooks/useData';
import { errorMessage, post } from '../../services/api';

export default function Simulator() {
  const [foods, setFoods] = useState<PickedFood[]>([]);
  const [hour, setHour] = useState(new Date().getHours());
  const [speed, setSpeed] = useState<'slow' | 'normal' | 'fast'>('normal');
  const [save, setSave] = useState(true);
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const run = useMutation({
    mutationFn: () => post('/ai/food-reaction', { foods: foods.map((f) => ({ foodId: f.foodId, servings: f.quantity })), mealHour: hour, eatingSpeed: speed, save }),
    onSuccess: (r) => {
      notify(save ? 'Analysis complete and saved to your history' : 'Analysis complete');
      if (save) refresh();
    },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  const d: any = run.data?.data;

  return (
    <>
      <PageHeader title="Food reaction simulator" description="Try a meal before you eat it. Three trained models and a set of written rules each give their own result, using the meal and your recent records." />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_1fr]">
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (foods.length) run.mutate(); }}>
          <Field label="Foods in the meal" hint="Only catalogue foods can be analysed, because the analysis needs their ingredients."><FoodPicker value={foods} onChange={setFoods} servingsOnly /></Field>
          <Field label={`Time of the meal: ${hour}:00`} htmlFor="sim-hour">
            <input id="sim-hour" type="range" min={0} max={23} value={hour} onChange={(e) => setHour(Number(e.target.value))} className="w-full accent-[rgb(var(--secondary))]" />
          </Field>
          <Field label="Eating speed"><Segmented label="Eating speed" value={speed} onChange={setSpeed} options={[{ value: 'slow', label: 'Slow' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Rushed' }]} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} /> Save the result to my prediction history</label>
          <button className="btn-primary" disabled={!foods.length || run.isPending}><FlaskConical className="h-4 w-4" /> {run.isPending ? 'Analysing' : 'Analyse this meal'}</button>
        </form>

        <div className="min-w-0 space-y-5">
          {!d && !run.isPending && (
            <div className="flex flex-col gap-4 rounded-md border border-dashed border-line px-5 py-6 sm:flex-row sm:items-center">
              {foods.length ? (
                <ul className="flex flex-wrap gap-2" aria-label="Foods on the plate">
                  {foods.map((f) => <li key={f.foodId ?? f.name} title={f.name}><FoodImageById foodId={f.foodId} size="md" /></li>)}
                </ul>
              ) : <FoodImage food={null} size="lg" />}
              <p className="text-sm text-muted">Pick some foods and press Analyse. Results show here, each with the reasons behind it.</p>
            </div>
          )}
          {run.isPending && <p className="text-sm text-muted">Running three models and the rule checks.</p>}
          {d && (
            <>
              <SevereNote text={d.severeSymptomNote} />
              <Sufficiency s={d.dataSufficiency} />
              {d.assumptions.length > 0 && (
                <div className="text-sm"><p className="font-medium">Assumptions</p><ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted">{d.assumptions.map((a: string) => <li key={a}>{a}</li>)}</ul></div>
              )}
              {d.personal.pastExposures > 0 && <p className="text-sm">You have logged {d.personal.pastExposures === 1 ? 'a meal' : `${d.personal.pastExposures} meals`} with these foods before. {d.personal.pastReactions} {d.personal.pastReactions === 1 ? 'was' : 'were'} followed by a symptom within 6 hours.</p>}
              <ModelResult title="Overall food reaction" result={d.reaction} />
              <ModelResult title="Bloating" result={d.bloating} />
              <ModelResult title="Digestion comfort" result={d.digestion} />
              <section className="panel p-4">
                <h3 className="text-sm font-semibold">Acidity-related symptoms</h3>
                <p className="mt-1 text-xs text-muted">{d.acidity.note} ({d.acidity.version})</p>
                <p className="mt-2 text-lg"><Level v={d.acidity.level} /> <span className="num text-sm text-muted">{d.acidity.score} of {d.acidity.maxScore} points</span></p>
                {d.acidity.factors.length > 0 && <ul className="mt-2 space-y-1 text-sm">{d.acidity.factors.map((f: any) => <li key={f.label} className="flex justify-between"><span>{f.label} <span className="text-xs text-muted">{f.note}</span></span><span className="num text-muted">+{f.points}</span></li>)}</ul>}
              </section>
              <Section title="What this cannot tell you">
                <ul className="list-disc space-y-1 pl-5 text-sm text-muted">{d.reaction.limitations.map((l: string) => <li key={l}>{l}</li>)}</ul>
              </Section>
              <Disclaimer />
            </>
          )}
        </div>
      </div>
    </>
  );
}
