import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { DateField } from '../src/components/DateField';
import { Btn, Chips, Field, Input, Note, Row, Screen, Segmented, Select, T } from '../src/components/ui';
import { errorMessage, put } from '../src/lib/api';
import { useAuth } from '../src/lib/auth';
import { clock, timeToDate } from '../src/lib/format';
import { useTheme } from '../src/lib/theme';
import { useToast } from '../src/lib/toast';

const DIETS = [
  { value: 'vegetarian', label: 'Vegetarian' }, { value: 'eggetarian', label: 'Eggetarian' }, { value: 'non-vegetarian', label: 'Non-vegetarian' },
  { value: 'vegan', label: 'Vegan' }, { value: 'jain', label: 'Jain' }, { value: 'no-preference', label: 'No preference' },
];
const GOALS = ['Less bloating', 'Less acidity', 'More regular stools', 'Find my trigger foods', 'Eat more fibre', 'Drink more water', 'Steadier meal times', 'Handle stress better'];
const RESTRICTIONS = ['No dairy', 'No gluten', 'No onion or garlic', 'No peanuts', 'Low spice'];
const CUISINES = ['South Indian', 'North Indian', 'Millet-based', 'Home-style', 'Street food'];
const num = (v: string) => (v.trim() === '' ? null : Number(v));

export default function Onboarding() {
  const { c } = useTheme();
  const { user, reload } = useAuth();
  const router = useRouter();
  const { notify } = useToast();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [f, setF] = useState({
    name: user?.name ?? '', age: '', heightCm: '', weightKg: '', activityLevel: '',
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
      router.replace('/(tabs)');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen title="Set up your profile">
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 22 }} accessibilityLabel={`Step ${step + 1} of 4: ${steps[step]}`}>
        {steps.map((s, i) => (
          <View key={s} style={{ flex: 1 }}>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= step ? c.secondary : c.line }} />
            <T size={11} tone={i === step ? 'ink' : 'muted'} weight={i === step ? '600' : '400'} style={{ marginTop: 4 }}>{s}</T>
          </View>
        ))}
      </View>

      {step === 0 && (
        <>
          <T size={22} weight="700">A little about you</T>
          <T tone="muted" size={14} style={{ marginVertical: 8 }}>Only your name is needed. Height and weight let GutGenome suggest a water goal and show BMI.</T>
          <Field label="Display name"><Input value={f.name} onChangeText={(v) => set({ name: v })} accessibilityLabel="Display name" /></Field>
          <Row gap={10}>
            <Field label="Age" style={{ flex: 1 }}><Input keyboardType="number-pad" value={f.age} onChangeText={(v) => set({ age: v })} placeholder="Optional" accessibilityLabel="Age" /></Field>
            <Field label="Height (cm)" style={{ flex: 1 }}><Input keyboardType="decimal-pad" value={f.heightCm} onChangeText={(v) => set({ heightCm: v })} placeholder="Optional" accessibilityLabel="Height in cm" /></Field>
            <Field label="Weight (kg)" style={{ flex: 1 }}><Input keyboardType="decimal-pad" value={f.weightKg} onChangeText={(v) => set({ weightKg: v })} placeholder="Optional" accessibilityLabel="Weight in kg" /></Field>
          </Row>
          <Field label="How active are you on most days?">
            <Segmented label="Activity level" value={f.activityLevel} onChange={(v) => set({ activityLevel: v })} options={[{ value: 'sedentary', label: 'Mostly sitting' }, { value: 'light', label: 'Light' }, { value: 'moderate', label: 'Moderate' }, { value: 'active', label: 'Very active' }]} />
          </Field>
        </>
      )}
      {step === 1 && (
        <>
          <T size={22} weight="700">How you eat</T>
          <T tone="muted" size={14} style={{ marginVertical: 8 }}>Used to filter the meal planner and food suggestions.</T>
          <Field label="Diet type"><Select label="Diet type" value={f.dietType} onChange={(v) => set({ dietType: v })} options={DIETS} /></Field>
          <Field label="Anything you avoid"><Chips label="Restrictions" all={RESTRICTIONS} picked={f.restrictions} onChange={(v) => set({ restrictions: v })} /></Field>
          <Field label="Food you like"><Chips label="Food preferences" all={CUISINES} picked={f.foodPreferences} onChange={(v) => set({ foodPreferences: v })} /></Field>
        </>
      )}
      {step === 2 && (
        <>
          <T size={22} weight="700">Your usual day</T>
          <T tone="muted" size={14} style={{ marginVertical: 8 }}>Rough meal times are enough. They set your water schedule and help spot late meals.</T>
          {(['breakfast', 'lunch', 'dinner'] as const).map((k) => (
            <Field key={k} label={k[0].toUpperCase() + k.slice(1)}>
              <DateField label={k} mode="time" value={timeToDate(f[k])} onChange={(d) => set({ [k]: clock(d) })} />
            </Field>
          ))}
          <Field label="Time zone" hint="Detected from your phone."><Input value={f.timezone} onChangeText={(v) => set({ timezone: v })} accessibilityLabel="Time zone" /></Field>
          <Field label="Food names">
            <Segmented label="Food name language" value={f.language} onChange={(v) => set({ language: v })} options={[{ value: 'en', label: 'English only' }, { value: 'ta', label: 'Add Tamil' }, { value: 'hi', label: 'Add Hindi' }]} />
          </Field>
        </>
      )}
      {step === 3 && (
        <>
          <T size={22} weight="700">What you want from GutGenome</T>
          <Field label="Goals (pick any)" style={{ marginTop: 12 }}><Chips label="Goals" all={GOALS} picked={f.goals} onChange={(v) => set({ goals: v })} /></Field>
          <Field label="Daily water goal (ml)" hint="2500 ml is a common starting point. Your needs depend on weather, activity and health, so change it any time.">
            <Input keyboardType="number-pad" value={f.hydrationGoalMl} onChangeText={(v) => set({ hydrationGoalMl: v })} accessibilityLabel="Daily water goal in ml" style={{ width: 140 }} />
          </Field>
          <Note><T tone="muted" size={12}>GutGenome shows patterns in what you record. It does not diagnose conditions. For strong or lasting symptoms, see a doctor.</T></Note>
        </>
      )}
      {error ? <Note tone="danger" style={{ marginTop: 12 }}>{error}</Note> : null}

      <Row style={{ marginTop: 24 }}>
        {step > 0 && <Btn label="Back" variant="quiet" onPress={() => setStep(step - 1)} />}
        <View style={{ flex: 1 }} />
        {step < 3 && <Btn label="Skip" variant="ghost" onPress={() => setStep(step + 1)} />}
        {step < 3 ? <Btn label="Continue" onPress={() => setStep(step + 1)} /> : <Btn label={saving ? 'Saving' : 'Finish setup'} busy={saving} onPress={finish} />}
      </Row>
    </Screen>
  );
}
