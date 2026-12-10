import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Field, ScalePicker, Segmented } from '../components/forms/Field';
import { FoodPicker, type PickedFood } from '../components/forms/FoodPicker';
import { get } from '../services/api';
import type { CustomFood, Meal } from '../types';
import { CATEGORY_GROUPS, CATEGORY_LABELS, TAG_OPTIONS } from '../utils/foodSearch';
import { BRISTOL, MEAL_CATEGORIES, STOOL_COLOURS, SYMPTOMS, fmtDateTime, fromLocalInput, sentence, toLocalInput } from '../utils/format';
import { useSaveRecord } from './tracker';

function Actions({ busy, onCancel, label = 'Save' }: { busy: boolean; onCancel: () => void; label?: string }) {
  return (
    <div className="flex justify-end gap-2 border-t border-line pt-4">
      <button type="button" className="btn-quiet" onClick={onCancel}>Cancel</button>
      <button className="btn-primary" disabled={busy}>{busy ? 'Saving' : label}</button>
    </div>
  );
}

function guessCategory(d = new Date()): Meal['mealCategory'] {
  const h = d.getHours();
  return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 19 ? 'snack' : 'dinner';
}

export function MealForm({ initial, close, preset }: { initial?: Meal; close: () => void; preset?: { foods: PickedFood[]; category?: Meal['mealCategory'] } }) {
  const [foods, setFoods] = useState<PickedFood[]>(initial ? initial.foodItems.map((f) => ({ foodId: f.foodId, name: f.name, quantity: f.quantity, unit: f.unit as PickedFood['unit'] })) : preset?.foods ?? []);
  const [category, setCategory] = useState<Meal['mealCategory']>(initial?.mealCategory ?? preset?.category ?? guessCategory());
  const [time, setTime] = useState(toLocalInput(initial?.mealTime ?? new Date()));
  const [portion, setPortion] = useState(initial?.portionSize ?? 'medium');
  const [speed, setSpeed] = useState(initial?.eatingSpeed ?? 'normal');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [err, setErr] = useState('');
  const save = useSaveRecord('/meals', initial?._id, close);
  return (
    <form className="space-y-5" onSubmit={(e) => {
      e.preventDefault();
      if (!foods.length) return setErr('Add at least one food');
      if (foods.some((f) => !(f.quantity > 0))) return setErr('Every food needs an amount above zero');
      setErr('');
      save.mutate({ foodItems: foods.map(({ foodId, name, quantity, unit }) => (foodId ? { foodId, quantity, unit } : { name, quantity, unit })), mealCategory: category, mealTime: fromLocalInput(time), portionSize: portion, eatingSpeed: speed, notes: notes || undefined });
    }}>
      <Field label="What did you eat?" error={err}><FoodPicker value={foods} onChange={setFoods} /></Field>
      <Field label="Meal"><Segmented label="Meal" value={category} onChange={setCategory} options={MEAL_CATEGORIES.map((c) => ({ value: c, label: sentence(c) }))} /></Field>
      <Field label="When" htmlFor="meal-time"><input id="meal-time" type="datetime-local" className="input" value={time} max={toLocalInput(new Date(Date.now() + 60_000))} onChange={(e) => setTime(e.target.value)} required /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Portion"><Segmented label="Portion" value={portion} onChange={setPortion} options={[{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Usual' }, { value: 'large', label: 'Large' }]} /></Field>
        <Field label="Eating speed"><Segmented label="Eating speed" value={speed} onChange={setSpeed} options={[{ value: 'slow', label: 'Slow' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Rushed' }]} /></Field>
      </div>
      <Field label="Notes" htmlFor="meal-notes"><textarea id="meal-notes" rows={2} className="input" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="Optional, for example eaten outside or extra ghee" /></Field>
      <Actions busy={save.isPending} onCancel={close} label={initial ? 'Save changes' : 'Save meal'} />
    </form>
  );
}

export function SymptomForm({ initial, close }: { initial?: any; close: () => void }) {
  const known = SYMPTOMS.some((s) => s.value === initial?.symptomType);
  const [type, setType] = useState<string>(initial ? (known ? initial.symptomType : 'other') : 'bloating');
  const [custom, setCustom] = useState(initial && !known ? initial.symptomType : '');
  const [severity, setSeverity] = useState<number | undefined>(initial?.severity);
  const [time, setTime] = useState(toLocalInput(initial?.date ?? new Date()));
  const [duration, setDuration] = useState(initial?.durationMinutes ? String(initial.durationMinutes) : '');
  const [mealId, setMealId] = useState<string>(initial?.associatedMealId ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [err, setErr] = useState('');
  const meals = useQuery({ queryKey: ['meals', 'recent-for-link'], queryFn: () => get<Meal[]>('/meals', { limit: 8 }) });
  const save = useSaveRecord('/symptoms', initial?._id, close);
  return (
    <form className="space-y-5" onSubmit={(e) => {
      e.preventDefault();
      if (!severity) return setErr('Pick how strong it was');
      if (type === 'other' && !custom.trim()) return setErr('Name the symptom');
      setErr('');
      save.mutate({ symptomType: type === 'other' ? custom.trim() : type, severity, date: fromLocalInput(time), durationMinutes: duration ? Number(duration) : undefined, associatedMealId: mealId || undefined, notes: notes || undefined });
    }}>
      <Field label="Symptom" htmlFor="sym-type">
        <select id="sym-type" className="input" value={type} onChange={(e) => setType(e.target.value)}>
          {SYMPTOMS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          <option value="other">Something else</option>
        </select>
      </Field>
      {type === 'other' && <Field label="Name it" htmlFor="sym-custom"><input id="sym-custom" className="input" value={custom} maxLength={60} onChange={(e) => setCustom(e.target.value)} /></Field>}
      <Field label="How strong?" error={err}><ScalePicker label="Severity" value={severity} onChange={setSeverity} low="Barely noticeable" high="Worst ever" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="When it started" htmlFor="sym-time"><input id="sym-time" type="datetime-local" className="input" value={time} max={toLocalInput(new Date(Date.now() + 60_000))} onChange={(e) => setTime(e.target.value)} required /></Field>
        <Field label="How long (minutes)" htmlFor="sym-dur"><input id="sym-dur" inputMode="numeric" className="input" value={duration} onChange={(e) => setDuration(e.target.value.replace(/\D/g, ''))} placeholder="Optional" /></Field>
      </div>
      <Field label="After which meal?" htmlFor="sym-meal" hint="Optional. Linking helps the trigger analysis.">
        <select id="sym-meal" className="input" value={mealId} onChange={(e) => setMealId(e.target.value)}>
          <option value="">Not sure</option>
          {meals.data?.map((m) => <option key={m._id} value={m._id}>{fmtDateTime(m.mealTime)}: {m.foodItems.map((f) => f.name).join(', ')}</option>)}
        </select>
      </Field>
      <Field label="Notes" htmlFor="sym-notes"><textarea id="sym-notes" rows={2} className="input" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} /></Field>
      {severity != null && severity >= 8 && <p className="rounded-md border border-warn/40 bg-warn/10 px-3 py-2 text-sm">That sounds strong. If it does not settle, or comes with blood, fever, weight loss or vomiting, please see a doctor.</p>}
      <Actions busy={save.isPending} onCancel={close} label={initial ? 'Save changes' : 'Save symptom'} />
    </form>
  );
}

export function WaterForm({ initial, close, units = 'ml' }: { initial?: any; close: () => void; units?: 'ml' | 'l' }) {
  const [unit, setUnit] = useState<'ml' | 'l'>(initial?.unit ?? units);
  const [qty, setQty] = useState(String(initial?.quantity ?? (units === 'l' ? 0.25 : 250)));
  const [time, setTime] = useState(toLocalInput(initial?.recordedAt ?? new Date()));
  const [err, setErr] = useState('');
  const save = useSaveRecord('/hydration', initial?._id, close);
  return (
    <form className="space-y-5" onSubmit={(e) => {
      e.preventDefault();
      const n = Number(qty);
      const ml = unit === 'l' ? n * 1000 : n;
      if (!(ml >= 1 && ml <= 5000)) return setErr('Enter an amount between 1 ml and 5 litres');
      setErr('');
      save.mutate({ quantity: n, unit, recordedAt: fromLocalInput(time) });
    }}>
      <Field label="Amount" error={err}>
        <div className="flex gap-2">
          <input className="input num w-32" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Amount" />
          <Segmented label="Unit" value={unit} onChange={setUnit} options={[{ value: 'ml', label: 'ml' }, { value: 'l', label: 'litres' }]} />
        </div>
      </Field>
      <div className="flex flex-wrap gap-2">
        {(unit === 'ml' ? [150, 250, 500, 750] : [0.25, 0.5, 1]).map((v) => <button type="button" key={v} className="btn-quiet py-1" onClick={() => setQty(String(v))}>{v} {unit}</button>)}
      </div>
      <Field label="When" htmlFor="w-time"><input id="w-time" type="datetime-local" className="input" value={time} onChange={(e) => setTime(e.target.value)} required /></Field>
      <Actions busy={save.isPending} onCancel={close} />
    </form>
  );
}

export function SleepForm({ initial, close }: { initial?: any; close: () => void }) {
  const [hours, setHours] = useState(String(initial?.sleepDuration ?? 7));
  const [quality, setQuality] = useState<number | undefined>(initial?.sleepQuality);
  const [day, setDay] = useState(toLocalInput(initial?.recordedAt ?? new Date()).slice(0, 10));
  const [err, setErr] = useState('');
  const save = useSaveRecord('/wellness/sleep', initial?._id, close);
  return (
    <form className="space-y-5" onSubmit={(e) => {
      e.preventDefault();
      const h = Number(hours);
      if (!(h >= 0 && h <= 24)) return setErr('Hours must be between 0 and 24');
      if (!quality) return setErr('Rate how well you slept');
      setErr('');
      // Sleep is filed at 07:00 on the morning you woke up. Before 7 am today, that would be in the future, so use now.
      const at = new Date(fromLocalInput(`${day}T07:00`));
      save.mutate({ sleepDuration: h, sleepQuality: quality, recordedAt: (at.getTime() > Date.now() ? new Date() : at).toISOString() });
    }}>
      <Field label="Morning of" htmlFor="s-day" hint="The day you woke up."><input id="s-day" type="date" className="input w-48" value={day} max={toLocalInput().slice(0, 10)} onChange={(e) => setDay(e.target.value)} /></Field>
      <Field label="Hours slept" htmlFor="s-h"><input id="s-h" inputMode="decimal" className="input num w-32" value={hours} onChange={(e) => setHours(e.target.value)} /></Field>
      <Field label="How well did you sleep?" error={err}><ScalePicker label="Sleep quality" min={1} max={5} value={quality} onChange={setQuality} low="Badly" high="Very well" /></Field>
      <Actions busy={save.isPending} onCancel={close} label="Save sleep" />
    </form>
  );
}

export function MoodForm({ initial, close }: { initial?: any; close: () => void }) {
  const [mood, setMood] = useState<number | undefined>(initial?.mood);
  const [stress, setStress] = useState<number | undefined>(initial?.stressLevel);
  const [time, setTime] = useState(toLocalInput(initial?.recordedAt ?? new Date()));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [err, setErr] = useState('');
  const save = useSaveRecord('/wellness/mood', initial?._id, close);
  return (
    <form className="space-y-5" onSubmit={(e) => {
      e.preventDefault();
      if (!mood || !stress) return setErr('Rate both mood and stress');
      setErr('');
      save.mutate({ mood, stressLevel: stress, recordedAt: fromLocalInput(time), notes: notes || undefined });
    }}>
      <Field label="Mood"><ScalePicker label="Mood" min={1} max={5} value={mood} onChange={setMood} low="Very low" high="Very good" /></Field>
      <Field label="Stress" error={err}><ScalePicker label="Stress" value={stress} onChange={setStress} low="Calm" high="Overwhelmed" /></Field>
      <Field label="When" htmlFor="m-time"><input id="m-time" type="datetime-local" className="input" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
      <Field label="What is going on?" htmlFor="m-notes"><textarea id="m-notes" rows={2} className="input" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="Optional, for example exams this week" /></Field>
      <Actions busy={save.isPending} onCancel={close} label="Save mood" />
    </form>
  );
}

// Simple drawings of the seven Bristol types, so the choice does not depend on reading the label alone.
export function BristolIcon({ type, className = 'h-7 w-14' }: { type: number; className?: string }) {
  const shapes: Record<number, JSX.Element> = {
    1: <g>{[6, 18, 30, 42].map((x, i) => <circle key={i} cx={x} cy={14 + (i % 2) * 3} r="4.5" />)}</g>,
    2: <path d="M4 15c0-5 5-6 9-6 3-3 9-3 12 0 3-3 9-3 12 0 4 0 9 1 9 6s-5 6-9 6c-3 3-9 3-12 0-3 3-9 3-12 0-4 0-9-1-9-6z" />,
    3: <g><rect x="4" y="9" width="48" height="12" rx="6" /><path d="M14 10v4M24 18v3M34 10v4M44 18v3" stroke="currentColor" strokeOpacity=".35" strokeWidth="1.5" /></g>,
    4: <rect x="3" y="10" width="50" height="10" rx="5" />,
    5: <g>{[8, 22, 37, 49].map((x, i) => <ellipse key={i} cx={x} cy={15 + (i % 2 ? 2 : -2)} rx="6" ry="4.5" />)}</g>,
    6: <path d="M4 17c3-6 7-2 9-6 3 5 6 0 9 4 2-4 6-3 8 1 3-5 6-2 8 1 3-3 7-1 10 2-2 4-6 2-9 4-3-2-6 1-9-1-3 3-6 0-9 1-3-1-6 2-9 0-3 1-6-2-8-6z" />,
    7: <path d="M2 18c6-5 10 3 16-1s10 3 16-1 10 3 18-1v4c-8 4-12-3-18 1s-10-3-16 1-10-3-16 1z" />,
  };
  return <svg viewBox="0 0 56 30" className={`${className} fill-[#7A4A21] dark:fill-[#C48A55]`} aria-hidden="true">{shapes[type]}</svg>;
}

export function StoolForm({ initial, close }: { initial?: any; close: () => void }) {
  const [type, setType] = useState<number | undefined>(initial?.bristolType);
  const [colour, setColour] = useState<string>(initial?.colour ?? '');
  const [freq, setFreq] = useState(String(initial?.frequency ?? 1));
  const [time, setTime] = useState(toLocalInput(initial?.recordedAt ?? new Date()));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [err, setErr] = useState('');
  const save = useSaveRecord('/stool', initial?._id, close);
  const picked = BRISTOL.find((b) => b.type === type);
  const pickedColour = STOOL_COLOURS.find((c) => c.value === colour);
  return (
    <form className="space-y-5" onSubmit={(e) => {
      e.preventDefault();
      if (!type) return setErr('Pick the type that looks closest');
      setErr('');
      save.mutate({ bristolType: type, colour: colour || undefined, frequency: Number(freq) || 1, recordedAt: fromLocalInput(time), notes: notes || undefined });
    }}>
      <Field label="Which looks closest? (Bristol stool chart)" error={err}>
        <div role="radiogroup" aria-label="Bristol type" className="grid gap-1.5">
          {BRISTOL.map((b) => (
            <button type="button" role="radio" aria-checked={type === b.type} key={b.type} onClick={() => setType(b.type)}
              className={`flex items-center gap-3 rounded border px-3 py-2 text-left text-sm ${type === b.type ? 'border-secondary bg-secondary/10' : 'border-line hover:border-secondary/50'}`}>
              <span className="num w-12 shrink-0 text-xs text-muted">Type {b.type}</span>
              <BristolIcon type={b.type} />
              <span className="flex-1">{b.label}</span>
            </button>
          ))}
        </div>
        {picked && <p className="hint">{picked.note} One day on its own means very little.</p>}
      </Field>
      <Field label="Colour (optional)">
        <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2">
          {STOOL_COLOURS.map((c) => (
            <button type="button" role="radio" aria-checked={colour === c.value} key={c.value} onClick={() => setColour(colour === c.value ? '' : c.value)}
              className={`flex items-center gap-1.5 rounded border px-2 py-1 text-xs ${colour === c.value ? 'border-secondary bg-secondary/10' : 'border-line'}`}>
              <span className="h-3 w-3 rounded-full border border-black/10" style={{ background: c.swatch }} />
              {c.label}
            </button>
          ))}
        </div>
        {pickedColour?.note && <p className="hint">{pickedColour.note}</p>}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="When" htmlFor="st-time"><input id="st-time" type="datetime-local" className="input" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        <Field label="Times (if several)" htmlFor="st-f"><input id="st-f" inputMode="numeric" className="input num w-24" value={freq} onChange={(e) => setFreq(e.target.value.replace(/\D/g, ''))} /></Field>
      </div>
      <Field label="Notes" htmlFor="st-n"><textarea id="st-n" rows={2} className="input" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} /></Field>
      <Actions busy={save.isPending} onCancel={close} label="Save" />
    </form>
  );
}

export const CRAVINGS = ['sweet', 'salty', 'spicy', 'fried', 'caffeine', 'dairy', 'other'];
export const TRIGGERS = ['hunger', 'stress', 'boredom', 'tiredness', 'habit', 'social', 'other'];

export function CravingForm({ initial, close }: { initial?: any; close: () => void }) {
  const [craving, setCraving] = useState<string>(initial?.craving ?? 'sweet');
  const [intensity, setIntensity] = useState<number | undefined>(initial?.intensity);
  const [trigger, setTrigger] = useState<string>(initial?.trigger ?? '');
  const [gaveIn, setGaveIn] = useState<boolean>(initial?.gaveIn ?? false);
  const [time, setTime] = useState(toLocalInput(initial?.recordedAt ?? new Date()));
  const [err, setErr] = useState('');
  const save = useSaveRecord('/cravings', initial?._id, close);
  return (
    <form className="space-y-5" onSubmit={(e) => {
      e.preventDefault();
      if (!intensity) return setErr('Rate how strong the craving was');
      setErr('');
      save.mutate({ craving, intensity, trigger: trigger || undefined, gaveIn, recordedAt: fromLocalInput(time) });
    }}>
      <Field label="Craving for"><Segmented label="Craving" value={craving} onChange={setCraving} options={CRAVINGS.map((c) => ({ value: c, label: sentence(c) }))} /></Field>
      <Field label="How strong?" error={err}><ScalePicker label="Intensity" min={1} max={5} value={intensity} onChange={setIntensity} low="Mild" high="Very strong" /></Field>
      <Field label="What set it off?" htmlFor="c-t">
        <select id="c-t" className="input" value={trigger} onChange={(e) => setTrigger(e.target.value)}>
          <option value="">Not sure</option>
          {TRIGGERS.map((t) => <option key={t} value={t}>{sentence(t)}</option>)}
        </select>
      </Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={gaveIn} onChange={(e) => setGaveIn(e.target.checked)} /> I had it</label>
      <Field label="When" htmlFor="c-time"><input id="c-time" type="datetime-local" className="input" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
      <Actions busy={save.isPending} onCancel={close} />
    </form>
  );
}

// A food the user saves for themselves. Nutrition is per serving, like the catalogue.
const NUTRITION_FIELDS: [keyof CustomFood['nutrition'], string, number][] = [
  ['kcal', 'Energy (kcal)', 3000], ['proteinG', 'Protein (g)', 200], ['fibreG', 'Fibre (g)', 100],
  ['ironMg', 'Iron (mg)', 100], ['calciumMg', 'Calcium (mg)', 3000], ['vitaminCMg', 'Vitamin C (mg)', 2000],
];
export function CustomFoodForm({ initial, close }: { initial?: CustomFood; close: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState(initial?.category ?? 'snack');
  const [diet, setDiet] = useState(initial?.diet ?? 'vegetarian');
  const [serving, setServing] = useState(initial?.serving ?? '1 bowl (200 g)');
  const [servingG, setServingG] = useState(String(initial?.servingG ?? 200));
  const [nutrition, setNutrition] = useState<Record<string, string>>(
    Object.fromEntries(NUTRITION_FIELDS.map(([k]) => [k, String(initial?.nutrition?.[k] ?? 0)])),
  );
  const [fodmap, setFodmap] = useState<number>(initial?.fodmap ?? 1);
  const [fat, setFat] = useState<number>(initial?.fat ?? 1);
  const [spice, setSpice] = useState<number>(initial?.spice ?? 0);
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [plants, setPlants] = useState((initial?.plants ?? []).join(', '));
  const [err, setErr] = useState<Record<string, string>>({});
  const save = useSaveRecord('/my-foods', initial?._id, close);
  const toggleTag = (t: string) => setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));

  return (
    <form className="space-y-5" onSubmit={(e) => {
      e.preventDefault();
      const next: Record<string, string> = {};
      if (name.trim().length < 2) next.name = 'Give the food a name';
      if (!serving.trim()) next.serving = 'Describe one serving, for example 1 bowl (200 g)';
      const g = Number(servingG);
      if (!(g >= 1 && g <= 2000)) next.servingG = 'Serving weight must be between 1 and 2000 g';
      const n = Object.fromEntries(NUTRITION_FIELDS.map(([k]) => [k, Number(nutrition[k])]));
      if (NUTRITION_FIELDS.some(([k, , max]) => !(n[k] >= 0 && n[k] <= max))) next.nutrition = 'Nutrition values must be numbers within a sensible range';
      setErr(next);
      if (Object.keys(next).length) return;
      save.mutate({
        name: name.trim(), category, diet, serving: serving.trim(), servingG: g, nutrition: n, fodmap, fat, spice, tags,
        plants: plants.split(',').map((p) => p.trim().toLowerCase()).filter(Boolean),
      });
    }}>
      <Field label="Name" htmlFor="cf-name" error={err.name}><input id="cf-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Amma's kozhukattai" /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type of food" htmlFor="cf-cat">
          <select id="cf-cat" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            {Object.entries(CATEGORY_GROUPS).map(([group, cats]) => (
              <optgroup key={group} label={group}>{cats.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}</optgroup>
            ))}
          </select>
        </Field>
        <Field label="Diet" htmlFor="cf-diet">
          <select id="cf-diet" className="input" value={diet} onChange={(e) => setDiet(e.target.value)}>
            <option value="vegan">Vegan</option><option value="vegetarian">Vegetarian</option><option value="eggetarian">Contains egg</option><option value="non-vegetarian">Non-vegetarian</option>
          </select>
        </Field>
        <Field label="One serving" htmlFor="cf-serving" error={err.serving}><input id="cf-serving" className="input" value={serving} onChange={(e) => setServing(e.target.value)} maxLength={60} /></Field>
        <Field label="Serving weight (g or ml)" htmlFor="cf-g" error={err.servingG}><input id="cf-g" className="input num" inputMode="decimal" value={servingG} onChange={(e) => setServingG(e.target.value)} /></Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Nutrition per serving</legend>
        <p className="mb-2 text-xs text-muted">Copy these from the packet label, or estimate. Leave 0 if you don't know.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {NUTRITION_FIELDS.map(([k, label]) => (
            <label key={k} className="text-xs text-muted">{label}
              <input className="input num mt-1" inputMode="decimal" value={nutrition[k]} onChange={(e) => setNutrition({ ...nutrition, [k]: e.target.value })} />
            </label>
          ))}
        </div>
        {err.nutrition && <p className="mt-1 text-xs text-danger">{err.nutrition}</p>}
      </fieldset>
      <Segmented label="FODMAP level (your best guess)" value={fodmap} onChange={setFodmap} options={[{ value: 0, label: 'Low' }, { value: 1, label: 'Medium' }, { value: 2, label: 'High' }]} />
      <Segmented label="Oil and fat" value={fat} onChange={setFat} options={[{ value: 0, label: 'Low' }, { value: 1, label: 'Medium' }, { value: 2, label: 'High' }]} />
      <Segmented label="Spice" value={spice} onChange={setSpice} options={[{ value: 0, label: 'None' }, { value: 1, label: 'Mild' }, { value: 2, label: 'Medium' }, { value: 3, label: 'Hot' }]} />
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">What applies</legend>
        <div className="flex flex-wrap gap-1.5">
          {TAG_OPTIONS.map((t) => (
            <button type="button" key={t} aria-pressed={tags.includes(t)} onClick={() => toggleTag(t)}
              className={`rounded-full border px-2.5 py-1 text-xs ${tags.includes(t) ? 'border-primary bg-primary/10 text-primary' : 'border-line text-muted'}`}>{sentence(t)}</button>
          ))}
        </div>
      </fieldset>
      <Field label="Plant ingredients" htmlFor="cf-plants" hint="Separate with commas. These count towards your weekly plant variety."><input id="cf-plants" className="input" value={plants} onChange={(e) => setPlants(e.target.value)} placeholder="rice, coconut, jaggery" /></Field>
      <Actions busy={save.isPending} onCancel={close} />
    </form>
  );
}
