import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Logo } from '../../components/common/Logo';
import { Field, Segmented } from '../../components/forms/Field';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMessage, put } from '../../services/api';
import { usePageTitle } from '../../components/common/PageHeader';

const DIETS = [
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'eggetarian', label: 'Eggetarian' },
  { value: 'non-vegetarian', label: 'Non-vegetarian' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'jain', label: 'Jain' },
  { value: 'no-preference', label: 'No preference' },
];
const GOALS = ['Less bloating', 'Less acidity', 'More regular stools', 'Find my trigger foods', 'Eat more fibre', 'Drink more water', 'Steadier meal times', 'Handle stress better'];
const RESTRICTIONS = ['No dairy', 'No gluten', 'No onion or garlic', 'No peanuts', 'Low spice'];
const CUISINES = ['South Indian', 'North Indian', 'Millet-based', 'Home-style', 'Street food'];

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
const num = (v: string) => (v.trim() === '' ? null : Number(v));

export default function Onboarding() {
  usePageTitle('Set up your profile');
  const { user, reload } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [f, setF] = useState({
    name: user?.name ?? '', age: '', heightCm: '', weightKg: '', activityLevel: '' as string,
    dietType: 'no-preference', restrictions: [] as string[], foodPreferences: [] as string[],
    breakfast: '08:00', lunch: '13:00', dinner: '20:00', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata', language: 'en',
    goals: [] as string[], hydrationGoalMl: '2500',
  });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));

  const steps = ['About you', 'Food', 'Your day', 'Goals'];
  const finish = async () => {
    setSaving(true);
    setError('');
    try {
      const age = num(f.age), h = num(f.heightCm), w = num(f.weightKg);
      if ((age != null && (age < 5 || age > 120)) || (h != null && (h < 50 || h > 250)) || (w != null && (w < 10 || w > 400))) throw new Error('Check the numbers on the first step: age 5 to 120, height 50 to 250 cm, weight 10 to 400 kg.');
      await put('/users/profile', {
        name: f.name.trim() || user?.name,
        ...(age != null && { age }),
        body: { ...(h != null && { heightCm: h }), ...(w != null && { weightKg: w }), ...(f.activityLevel && { activityLevel: f.activityLevel }) },
        dietaryProfile: { dietType: f.dietType, restrictions: f.restrictions, goals: f.goals },
        preferences: { foodPreferences: f.foodPreferences, mealSchedule: { breakfast: f.breakfast, lunch: f.lunch, dinner: f.dinner }, timezone: f.timezone, language: f.language },
        settings: { onboardingComplete: true },
      });
      await put('/users/preferences', { dashboardPreferences: { hydrationGoalMl: Number(f.hydrationGoalMl) || 2500 } });
      await reload();
      notify('Profile saved. Start by logging your next meal.');
      navigate('/app', { replace: true });
    } catch (e) {
      setError(e instanceof Error && !('response' in e) ? e.message : errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const chips = (all: string[], picked: string[], onChange: (v: string[]) => void, label: string) => (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {all.map((g) => (
        <button type="button" key={g} aria-pressed={picked.includes(g)} onClick={() => onChange(toggle(picked, g))}
          className={`rounded border px-3 py-1.5 text-sm ${picked.includes(g) ? 'border-secondary bg-secondary/10 text-ink' : 'border-line text-muted hover:text-ink'}`}>
          {g}
        </button>
      ))}
    </div>
  );

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <Logo />
      <ol className="mt-8 flex gap-2" aria-label="Setup steps">
        {steps.map((s, i) => (
          <li key={s} className="flex-1">
            <span className={`block h-1 rounded ${i <= step ? 'bg-secondary' : 'bg-line'}`} />
            <span className={`mt-1.5 block text-xs ${i === step ? 'font-medium text-ink' : 'text-muted'}`}>{s}</span>
          </li>
        ))}
      </ol>

      <div className="mt-8 space-y-5">
        {step === 0 && (
          <>
            <h1 className="font-brand text-2xl font-semibold">A little about you</h1>
            <p className="text-sm text-muted">Only your name is needed. Height and weight let GutGenome suggest a water goal and show BMI.</p>
            <Field label="Display name" htmlFor="o-name"><input id="o-name" className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Age" htmlFor="o-age"><input id="o-age" inputMode="numeric" className="input" value={f.age} onChange={(e) => set({ age: e.target.value })} placeholder="Optional" /></Field>
              <Field label="Height (cm)" htmlFor="o-h"><input id="o-h" inputMode="decimal" className="input" value={f.heightCm} onChange={(e) => set({ heightCm: e.target.value })} placeholder="Optional" /></Field>
              <Field label="Weight (kg)" htmlFor="o-w"><input id="o-w" inputMode="decimal" className="input" value={f.weightKg} onChange={(e) => set({ weightKg: e.target.value })} placeholder="Optional" /></Field>
            </div>
            <Field label="How active are you on most days?">
              <Segmented label="Activity level" value={f.activityLevel} onChange={(v) => set({ activityLevel: v })} options={[{ value: 'sedentary', label: 'Mostly sitting' }, { value: 'light', label: 'Light' }, { value: 'moderate', label: 'Moderate' }, { value: 'active', label: 'Very active' }]} />
            </Field>
          </>
        )}
        {step === 1 && (
          <>
            <h1 className="font-brand text-2xl font-semibold">How you eat</h1>
            <p className="text-sm text-muted">Used to filter the meal planner and food suggestions.</p>
            <Field label="Diet type">
              <select className="input" value={f.dietType} onChange={(e) => set({ dietType: e.target.value })}>
                {DIETS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </Field>
            <Field label="Anything you avoid">{chips(RESTRICTIONS, f.restrictions, (v) => set({ restrictions: v }), 'Restrictions')}</Field>
            <Field label="Food you like">{chips(CUISINES, f.foodPreferences, (v) => set({ foodPreferences: v }), 'Food preferences')}</Field>
          </>
        )}
        {step === 2 && (
          <>
            <h1 className="font-brand text-2xl font-semibold">Your usual day</h1>
            <p className="text-sm text-muted">Rough meal times are enough. They set your water schedule and help spot late meals.</p>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Breakfast" htmlFor="o-b"><input id="o-b" type="time" className="input" value={f.breakfast} onChange={(e) => set({ breakfast: e.target.value })} /></Field>
              <Field label="Lunch" htmlFor="o-l"><input id="o-l" type="time" className="input" value={f.lunch} onChange={(e) => set({ lunch: e.target.value })} /></Field>
              <Field label="Dinner" htmlFor="o-d"><input id="o-d" type="time" className="input" value={f.dinner} onChange={(e) => set({ dinner: e.target.value })} /></Field>
            </div>
            <Field label="Time zone" htmlFor="o-tz" hint="Detected from your browser."><input id="o-tz" className="input" value={f.timezone} onChange={(e) => set({ timezone: e.target.value })} /></Field>
            <Field label="Food names">
              <Segmented label="Food name language" value={f.language} onChange={(v) => set({ language: v })} options={[{ value: 'en', label: 'English only' }, { value: 'ta', label: 'Add Tamil' }, { value: 'hi', label: 'Add Hindi' }]} />
            </Field>
          </>
        )}
        {step === 3 && (
          <>
            <h1 className="font-brand text-2xl font-semibold">What you want from GutGenome</h1>
            <Field label="Goals (pick any)">{chips(GOALS, f.goals, (v) => set({ goals: v }), 'Goals')}</Field>
            <Field label="Daily water goal (ml)" htmlFor="o-water" hint="2500 ml is a common starting point. Your needs depend on weather, activity and health, so change it any time.">
              <input id="o-water" inputMode="numeric" className="input w-40" value={f.hydrationGoalMl} onChange={(e) => set({ hydrationGoalMl: e.target.value })} />
            </Field>
            <p className="rounded-md bg-sunken px-3.5 py-3 text-xs text-muted">GutGenome shows patterns in what you record. It does not diagnose conditions. For strong or lasting symptoms, see a doctor.</p>
          </>
        )}
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>

      <div className="mt-8 flex items-center gap-2">
        {step > 0 && <button className="btn-quiet" onClick={() => setStep(step - 1)}>Back</button>}
        <div className="ml-auto flex gap-2">
          {step < 3 && <button className="btn-ghost" onClick={() => setStep(step + 1)}>Skip</button>}
          {step < 3 ? <button className="btn-primary" onClick={() => setStep(step + 1)}>Continue</button> : <button className="btn-primary" onClick={finish} disabled={saving}>{saving ? 'Saving' : 'Finish setup'}</button>}
        </div>
      </div>
    </div>
  );
}
