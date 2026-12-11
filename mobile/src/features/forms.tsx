import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { BristolIcon } from '../components/Bristol';
import { DateField } from '../components/DateField';
import { FoodPicker, type PickedFood } from '../components/FoodPicker';
import { Btn, Chips, Field, Input, Note, Row, ScalePicker, Segmented, Select, SheetBody, SwitchRow, T } from '../components/ui';
import { get } from '../lib/api';
import { useSaveRecord } from '../lib/data';
import { CATEGORY_GROUPS, CATEGORY_LABELS, TAG_OPTIONS } from '../lib/foodSearch';
import { BRISTOL, MEAL_CATEGORIES, STOOL_COLOURS, SYMPTOMS, dayKey, fmtDateTime, sentence } from '../lib/format';
import { alpha, useTheme } from '../lib/theme';
import type { CustomFood, Meal } from '../lib/types';

function Actions({ busy, onCancel, onSave, label = 'Save' }: { busy: boolean; onCancel: () => void; onSave: () => void; label?: string }) {
  return (
    <Row style={{ justifyContent: 'flex-end', marginTop: 8 }}>
      <Btn label="Cancel" variant="quiet" onPress={onCancel} />
      <Btn label={busy ? 'Saving' : label} busy={busy} onPress={onSave} />
    </Row>
  );
}

const inAMinute = () => new Date(Date.now() + 60_000);

function guessCategory(d = new Date()): Meal['mealCategory'] {
  const h = d.getHours();
  return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 19 ? 'snack' : 'dinner';
}

export function MealForm({ initial, close, preset }: { initial?: Meal; close: () => void; preset?: { foods: PickedFood[]; category?: Meal['mealCategory'] } }) {
  const [foods, setFoods] = useState<PickedFood[]>(initial ? initial.foodItems.map((f) => ({ foodId: f.foodId, name: f.name, quantity: f.quantity, unit: f.unit as PickedFood['unit'] })) : preset?.foods ?? []);
  const [category, setCategory] = useState<Meal['mealCategory']>(initial?.mealCategory ?? preset?.category ?? guessCategory());
  const [time, setTime] = useState(new Date(initial?.mealTime ?? Date.now()));
  const [portion, setPortion] = useState(initial?.portionSize ?? 'medium');
  const [speed, setSpeed] = useState(initial?.eatingSpeed ?? 'normal');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [err, setErr] = useState('');
  const save = useSaveRecord('/meals', initial?._id, close);
  const submit = () => {
    if (!foods.length) return setErr('Add at least one food');
    if (foods.some((f) => !(f.quantity > 0))) return setErr('Every food needs an amount above zero');
    setErr('');
    save.mutate({
      foodItems: foods.map(({ foodId, name, quantity, unit }) => (foodId ? { foodId, quantity, unit } : { name, quantity, unit })),
      mealCategory: category, mealTime: time.toISOString(), portionSize: portion, eatingSpeed: speed, notes: notes || undefined,
    });
  };
  return (
    <SheetBody>
      <Field label="What did you eat?" error={err}><FoodPicker value={foods} onChange={setFoods} /></Field>
      <Field label="Meal"><Segmented label="Meal" value={category} onChange={setCategory} options={MEAL_CATEGORIES.map((c) => ({ value: c, label: sentence(c) }))} /></Field>
      <Field label="When"><DateField label="Meal time" value={time} onChange={setTime} maximumDate={inAMinute()} /></Field>
      <Field label="Portion"><Segmented label="Portion" value={portion} onChange={setPortion} options={[{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Usual' }, { value: 'large', label: 'Large' }]} /></Field>
      <Field label="Eating speed"><Segmented label="Eating speed" value={speed} onChange={setSpeed} options={[{ value: 'slow', label: 'Slow' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Rushed' }]} /></Field>
      <Field label="Notes"><Input multiline value={notes} maxLength={500} onChangeText={setNotes} placeholder="Optional, for example eaten outside or extra ghee" accessibilityLabel="Notes" /></Field>
      <Actions busy={save.isPending} onCancel={close} onSave={submit} label={initial ? 'Save changes' : 'Save meal'} />
    </SheetBody>
  );
}

export function SymptomForm({ initial, close }: { initial?: any; close: () => void }) {
  const known = SYMPTOMS.some((s) => s.value === initial?.symptomType);
  const [type, setType] = useState<string>(initial ? (known ? initial.symptomType : 'other') : 'bloating');
  const [custom, setCustom] = useState(initial && !known ? initial.symptomType : '');
  const [severity, setSeverity] = useState<number | undefined>(initial?.severity);
  const [time, setTime] = useState(new Date(initial?.date ?? Date.now()));
  const [duration, setDuration] = useState(initial?.durationMinutes ? String(initial.durationMinutes) : '');
  const [mealId, setMealId] = useState<string>(initial?.associatedMealId ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [err, setErr] = useState('');
  const meals = useQuery({ queryKey: ['meals', 'recent-for-link'], queryFn: () => get<Meal[]>('/meals', { limit: 8 }) });
  const save = useSaveRecord('/symptoms', initial?._id, close);
  const submit = () => {
    if (!severity) return setErr('Pick how strong it was');
    if (type === 'other' && !custom.trim()) return setErr('Name the symptom');
    setErr('');
    save.mutate({ symptomType: type === 'other' ? custom.trim() : type, severity, date: time.toISOString(), durationMinutes: duration ? Number(duration) : undefined, associatedMealId: mealId || undefined, notes: notes || undefined });
  };
  return (
    <SheetBody>
      <Field label="Symptom">
        <Select label="Symptom" value={type} onChange={setType} options={[...SYMPTOMS, { value: 'other', label: 'Something else' }]} />
      </Field>
      {type === 'other' && <Field label="Name it"><Input value={custom} maxLength={60} onChangeText={setCustom} accessibilityLabel="Symptom name" /></Field>}
      <Field label="How strong?" error={err}><ScalePicker label="Severity" value={severity} onChange={setSeverity} low="Barely noticeable" high="Worst ever" /></Field>
      <Field label="When it started"><DateField label="Symptom time" value={time} onChange={setTime} maximumDate={inAMinute()} /></Field>
      <Field label="How long (minutes)"><Input keyboardType="number-pad" value={duration} onChangeText={(t) => setDuration(t.replace(/\D/g, ''))} placeholder="Optional" accessibilityLabel="Duration in minutes" /></Field>
      <Field label="After which meal?" hint="Optional. Linking helps the trigger analysis.">
        <Select label="Meal before the symptom" value={mealId} onChange={setMealId}
          options={[{ value: '', label: 'Not sure' }, ...(meals.data ?? []).map((m) => ({ value: m._id, label: m.foodItems.map((f) => f.name).join(', '), sub: fmtDateTime(m.mealTime) }))]} />
      </Field>
      <Field label="Notes"><Input multiline value={notes} maxLength={500} onChangeText={setNotes} accessibilityLabel="Notes" /></Field>
      {severity != null && severity >= 8 && <Note tone="warn" style={{ marginBottom: 14 }}>That sounds strong. If it does not settle, or comes with blood, fever, weight loss or vomiting, please see a doctor.</Note>}
      <Actions busy={save.isPending} onCancel={close} onSave={submit} label={initial ? 'Save changes' : 'Save symptom'} />
    </SheetBody>
  );
}

export function WaterForm({ initial, close, units = 'ml' }: { initial?: any; close: () => void; units?: 'ml' | 'l' }) {
  const [unit, setUnit] = useState<'ml' | 'l'>(initial?.unit ?? units);
  const [qty, setQty] = useState(String(initial?.quantity ?? (units === 'l' ? 0.25 : 250)));
  const [time, setTime] = useState(new Date(initial?.recordedAt ?? Date.now()));
  const [err, setErr] = useState('');
  const save = useSaveRecord('/hydration', initial?._id, close);
  const submit = () => {
    const n = Number(qty.replace(',', '.'));
    const ml = unit === 'l' ? n * 1000 : n;
    if (!(ml >= 1 && ml <= 5000)) return setErr('Enter an amount between 1 ml and 5 litres');
    setErr('');
    save.mutate({ quantity: n, unit, recordedAt: time.toISOString() });
  };
  return (
    <SheetBody>
      <Field label="Amount" error={err}>
        <Row wrap>
          <Input keyboardType="decimal-pad" value={qty} onChangeText={setQty} accessibilityLabel="Amount" style={{ width: 110 }} />
          <Segmented label="Unit" value={unit} onChange={setUnit} options={[{ value: 'ml', label: 'ml' }, { value: 'l', label: 'litres' }]} />
        </Row>
      </Field>
      <Row wrap style={{ marginBottom: 18 }}>
        {(unit === 'ml' ? [150, 250, 500, 750] : [0.25, 0.5, 1]).map((v) => <Btn key={v} small variant="quiet" label={`${v} ${unit}`} onPress={() => setQty(String(v))} />)}
      </Row>
      <Field label="When"><DateField label="Water time" value={time} onChange={setTime} maximumDate={inAMinute()} /></Field>
      <Actions busy={save.isPending} onCancel={close} onSave={submit} />
    </SheetBody>
  );
}

export function SleepForm({ initial, close }: { initial?: any; close: () => void }) {
  const [hours, setHours] = useState(String(initial?.sleepDuration ?? 7));
  const [quality, setQuality] = useState<number | undefined>(initial?.sleepQuality);
  const [day, setDay] = useState(new Date(initial?.recordedAt ?? Date.now()));
  const [err, setErr] = useState('');
  const save = useSaveRecord('/wellness/sleep', initial?._id, close);
  const submit = () => {
    const h = Number(hours.replace(',', '.'));
    if (!(h >= 0 && h <= 24)) return setErr('Hours must be between 0 and 24');
    if (!quality) return setErr('Rate how well you slept');
    setErr('');
    // Sleep is filed at 07:00 on the morning you woke up. Before 7 am today, that would be in the future, so use now.
    const at = new Date(`${dayKey(day)}T07:00:00`);
    save.mutate({ sleepDuration: h, sleepQuality: quality, recordedAt: (at.getTime() > Date.now() ? new Date() : at).toISOString() });
  };
  return (
    <SheetBody>
      <Field label="Morning of" hint="The day you woke up."><DateField label="Morning of" mode="date" value={day} onChange={setDay} maximumDate={new Date()} /></Field>
      <Field label="Hours slept"><Input keyboardType="decimal-pad" value={hours} onChangeText={setHours} accessibilityLabel="Hours slept" style={{ width: 110 }} /></Field>
      <Field label="How well did you sleep?" error={err}><ScalePicker label="Sleep quality" min={1} max={5} value={quality} onChange={setQuality} low="Badly" high="Very well" /></Field>
      <Actions busy={save.isPending} onCancel={close} onSave={submit} label="Save sleep" />
    </SheetBody>
  );
}

export function MoodForm({ initial, close }: { initial?: any; close: () => void }) {
  const [mood, setMood] = useState<number | undefined>(initial?.mood);
  const [stress, setStress] = useState<number | undefined>(initial?.stressLevel);
  const [time, setTime] = useState(new Date(initial?.recordedAt ?? Date.now()));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [err, setErr] = useState('');
  const save = useSaveRecord('/wellness/mood', initial?._id, close);
  const submit = () => {
    if (!mood || !stress) return setErr('Rate both mood and stress');
    setErr('');
    save.mutate({ mood, stressLevel: stress, recordedAt: time.toISOString(), notes: notes || undefined });
  };
  return (
    <SheetBody>
      <Field label="Mood"><ScalePicker label="Mood" min={1} max={5} value={mood} onChange={setMood} low="Very low" high="Very good" /></Field>
      <Field label="Stress" error={err}><ScalePicker label="Stress" value={stress} onChange={setStress} low="Calm" high="Overwhelmed" /></Field>
      <Field label="When"><DateField label="Mood time" value={time} onChange={setTime} maximumDate={inAMinute()} /></Field>
      <Field label="What is going on?"><Input multiline value={notes} maxLength={500} onChangeText={setNotes} placeholder="Optional, for example exams this week" accessibilityLabel="Notes" /></Field>
      <Actions busy={save.isPending} onCancel={close} onSave={submit} label="Save mood" />
    </SheetBody>
  );
}

export function StoolForm({ initial, close }: { initial?: any; close: () => void }) {
  const { c } = useTheme();
  const [type, setType] = useState<number | undefined>(initial?.bristolType);
  const [colour, setColour] = useState<string>(initial?.colour ?? '');
  const [freq, setFreq] = useState(String(initial?.frequency ?? 1));
  const [time, setTime] = useState(new Date(initial?.recordedAt ?? Date.now()));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [err, setErr] = useState('');
  const save = useSaveRecord('/stool', initial?._id, close);
  const picked = BRISTOL.find((b) => b.type === type);
  const pickedColour = STOOL_COLOURS.find((x) => x.value === colour);
  const submit = () => {
    if (!type) return setErr('Pick the type that looks closest');
    setErr('');
    save.mutate({ bristolType: type, colour: colour || undefined, frequency: Number(freq) || 1, recordedAt: time.toISOString(), notes: notes || undefined });
  };
  return (
    <SheetBody>
      <Field label="Which looks closest? (Bristol stool chart)" error={err} hint={picked ? `${picked.note} One day on its own means very little.` : undefined}>
        <View accessibilityRole="radiogroup" style={{ gap: 6 }}>
          {BRISTOL.map((b) => {
            const on = type === b.type;
            return (
              <Pressable key={b.type} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`Type ${b.type}: ${b.label}`} onPress={() => setType(b.type)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, borderColor: on ? c.secondary : c.line, backgroundColor: on ? alpha(c.secondary, 0.1) : c.surface }}>
                <T tone="muted" size={12} mono style={{ width: 44 }}>Type {b.type}</T>
                <BristolIcon type={b.type} width={48} />
                <T size={14} style={{ flex: 1 }}>{b.label}</T>
              </Pressable>
            );
          })}
        </View>
      </Field>
      <Field label="Colour (optional)" hint={pickedColour?.note}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {STOOL_COLOURS.map((x) => {
            const on = colour === x.value;
            return (
              <Pressable key={x.value} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setColour(on ? '' : x.value)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 6, borderColor: on ? c.secondary : c.line, backgroundColor: on ? alpha(c.secondary, 0.1) : c.surface }}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: x.swatch, borderWidth: 1, borderColor: 'rgba(0,0,0,0.1)' }} />
                <T size={13}>{x.label}</T>
              </Pressable>
            );
          })}
        </View>
      </Field>
      <Field label="When"><DateField label="Time" value={time} onChange={setTime} maximumDate={inAMinute()} /></Field>
      <Field label="Times (if several)"><Input keyboardType="number-pad" value={freq} onChangeText={(t) => setFreq(t.replace(/\D/g, ''))} accessibilityLabel="Times" style={{ width: 90 }} /></Field>
      <Field label="Notes"><Input multiline value={notes} maxLength={500} onChangeText={setNotes} accessibilityLabel="Notes" /></Field>
      <Actions busy={save.isPending} onCancel={close} onSave={submit} />
    </SheetBody>
  );
}

export const CRAVINGS = ['sweet', 'salty', 'spicy', 'fried', 'caffeine', 'dairy', 'other'];
export const TRIGGERS = ['hunger', 'stress', 'boredom', 'tiredness', 'habit', 'social', 'other'];

export function CravingForm({ initial, close }: { initial?: any; close: () => void }) {
  const [craving, setCraving] = useState<string>(initial?.craving ?? 'sweet');
  const [intensity, setIntensity] = useState<number | undefined>(initial?.intensity);
  const [trigger, setTrigger] = useState<string>(initial?.trigger ?? '');
  const [gaveIn, setGaveIn] = useState<boolean>(initial?.gaveIn ?? false);
  const [time, setTime] = useState(new Date(initial?.recordedAt ?? Date.now()));
  const [err, setErr] = useState('');
  const save = useSaveRecord('/cravings', initial?._id, close);
  const submit = () => {
    if (!intensity) return setErr('Rate how strong the craving was');
    setErr('');
    save.mutate({ craving, intensity, trigger: trigger || undefined, gaveIn, recordedAt: time.toISOString() });
  };
  return (
    <SheetBody>
      <Field label="Craving for"><Segmented label="Craving" value={craving} onChange={setCraving} options={CRAVINGS.map((x) => ({ value: x, label: sentence(x) }))} /></Field>
      <Field label="How strong?" error={err}><ScalePicker label="Intensity" min={1} max={5} value={intensity} onChange={setIntensity} low="Mild" high="Very strong" /></Field>
      <Field label="What set it off?">
        <Select label="Trigger" value={trigger} onChange={setTrigger} options={[{ value: '', label: 'Not sure' }, ...TRIGGERS.map((t) => ({ value: t, label: sentence(t) }))]} />
      </Field>
      <SwitchRow label="I had it" value={gaveIn} onChange={setGaveIn} />
      <Field label="When" style={{ marginTop: 10 }}><DateField label="Craving time" value={time} onChange={setTime} maximumDate={inAMinute()} /></Field>
      <Actions busy={save.isPending} onCancel={close} onSave={submit} />
    </SheetBody>
  );
}

// A food the user saves for themselves. Nutrition is per serving, like the catalogue.
const NUTRITION_FIELDS: [keyof CustomFood['nutrition'], string, number][] = [
  ['kcal', 'Energy (kcal)', 3000], ['proteinG', 'Protein (g)', 200], ['fibreG', 'Fibre (g)', 100],
  ['ironMg', 'Iron (mg)', 100], ['calciumMg', 'Calcium (mg)', 3000], ['vitaminCMg', 'Vitamin C (mg)', 2000],
];
const CATEGORY_OPTIONS = Object.entries(CATEGORY_GROUPS).flatMap(([group, cats]) => cats.map((x) => ({ value: x, label: CATEGORY_LABELS[x], group })));

export function CustomFoodForm({ initial, close }: { initial?: CustomFood; close: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState(initial?.category ?? 'snack');
  const [diet, setDiet] = useState(initial?.diet ?? 'vegetarian');
  const [serving, setServing] = useState(initial?.serving ?? '1 bowl (200 g)');
  const [servingG, setServingG] = useState(String(initial?.servingG ?? 200));
  const [nutrition, setNutrition] = useState<Record<string, string>>(Object.fromEntries(NUTRITION_FIELDS.map(([k]) => [k, String(initial?.nutrition?.[k] ?? 0)])));
  const [fodmap, setFodmap] = useState<number>(initial?.fodmap ?? 1);
  const [fat, setFat] = useState<number>(initial?.fat ?? 1);
  const [spice, setSpice] = useState<number>(initial?.spice ?? 0);
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [plants, setPlants] = useState((initial?.plants ?? []).join(', '));
  const [err, setErr] = useState<Record<string, string>>({});
  const save = useSaveRecord('/my-foods', initial?._id, close);
  const submit = () => {
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = 'Give the food a name';
    if (!serving.trim()) next.serving = 'Describe one serving, for example 1 bowl (200 g)';
    const g = Number(servingG);
    if (!(g >= 1 && g <= 2000)) next.servingG = 'Serving weight must be between 1 and 2000 g';
    const n = Object.fromEntries(NUTRITION_FIELDS.map(([k]) => [k, Number(nutrition[k])]));
    if (NUTRITION_FIELDS.some(([k, , max]) => !(n[k] >= 0 && n[k] <= max))) next.nutrition = 'Nutrition values must be numbers within a sensible range';
    setErr(next);
    if (Object.keys(next).length) return;
    save.mutate({ name: name.trim(), category, diet, serving: serving.trim(), servingG: g, nutrition: n, fodmap, fat, spice, tags, plants: plants.split(',').map((p) => p.trim().toLowerCase()).filter(Boolean) });
  };
  return (
    <SheetBody>
      <Field label="Name" error={err.name}><Input value={name} onChangeText={setName} maxLength={80} placeholder="Amma's kozhukattai" accessibilityLabel="Name" /></Field>
      <Field label="Type of food"><Select label="Type of food" value={category} onChange={setCategory} options={CATEGORY_OPTIONS} /></Field>
      <Field label="Diet">
        <Select label="Diet" value={diet} onChange={setDiet} options={[{ value: 'vegan', label: 'Vegan' }, { value: 'vegetarian', label: 'Vegetarian' }, { value: 'eggetarian', label: 'Contains egg' }, { value: 'non-vegetarian', label: 'Non-vegetarian' }]} />
      </Field>
      <Field label="One serving" error={err.serving}><Input value={serving} onChangeText={setServing} maxLength={60} accessibilityLabel="One serving" /></Field>
      <Field label="Serving weight (g or ml)" error={err.servingG}><Input keyboardType="decimal-pad" value={servingG} onChangeText={setServingG} accessibilityLabel="Serving weight" style={{ width: 120 }} /></Field>
      <Field label="Nutrition per serving" hint="Copy these from the packet label, or estimate. Leave 0 if you don't know." error={err.nutrition}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {NUTRITION_FIELDS.map(([k, label]) => (
            <View key={k} style={{ width: '47%' }}>
              <T tone="muted" size={12}>{label}</T>
              <Input keyboardType="decimal-pad" value={nutrition[k]} onChangeText={(t) => setNutrition({ ...nutrition, [k]: t })} accessibilityLabel={label} />
            </View>
          ))}
        </View>
      </Field>
      <Field label="FODMAP level (your best guess)"><Segmented label="FODMAP level" value={fodmap} onChange={setFodmap} options={[{ value: 0, label: 'Low' }, { value: 1, label: 'Medium' }, { value: 2, label: 'High' }]} /></Field>
      <Field label="Oil and fat"><Segmented label="Oil and fat" value={fat} onChange={setFat} options={[{ value: 0, label: 'Low' }, { value: 1, label: 'Medium' }, { value: 2, label: 'High' }]} /></Field>
      <Field label="Spice"><Segmented label="Spice" value={spice} onChange={setSpice} options={[{ value: 0, label: 'None' }, { value: 1, label: 'Mild' }, { value: 2, label: 'Medium' }, { value: 3, label: 'Hot' }]} /></Field>
      <Field label="What applies"><Chips label="Tags" all={TAG_OPTIONS} picked={tags} onChange={setTags} format={sentence} /></Field>
      <Field label="Plant ingredients" hint="Separate with commas. These count towards your weekly plant variety.">
        <Input value={plants} onChangeText={setPlants} placeholder="rice, coconut, jaggery" accessibilityLabel="Plant ingredients" />
      </Field>
      <Actions busy={save.isPending} onCancel={close} onSave={submit} />
    </SheetBody>
  );
}
