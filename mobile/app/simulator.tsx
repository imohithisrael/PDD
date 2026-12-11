import Slider from '../src/components/Slider';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { FoodImage, FoodImageById } from '../src/components/FoodImage';
import { FoodPicker, type PickedFood } from '../src/components/FoodPicker';
import { Btn, Bullets, Disclaimer, Field, Panel, Row, Screen, Section, Segmented, SwitchRow, T } from '../src/components/ui';
import { Level, ModelResult, SevereNote, Sufficiency } from '../src/features/aiResult';
import { errorMessage, post } from '../src/lib/api';
import { useRefreshAfterChange } from '../src/lib/data';
import { useTheme } from '../src/lib/theme';
import { useToast } from '../src/lib/toast';

export default function Simulator() {
  const { c } = useTheme();
  const [foods, setFoods] = useState<PickedFood[]>([]);
  const [hour, setHour] = useState(new Date().getHours());
  const [speed, setSpeed] = useState<'slow' | 'normal' | 'fast'>('normal');
  const [save, setSave] = useState(true);
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const run = useMutation({
    mutationFn: () => post('/ai/food-reaction', { foods: foods.map((f) => ({ foodId: f.foodId, servings: f.quantity })), mealHour: hour, eatingSpeed: speed, save }),
    onSuccess: () => { notify(save ? 'Analysis complete and saved to your history' : 'Analysis complete'); if (save) refresh(); },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  const d: any = run.data?.data;
  return (
    <Screen title="Food reaction simulator" intro="Try a meal before you eat it. Three trained models and a set of written rules each give their own result, using the meal and your recent records.">
      <Field label="Foods in the meal" hint="Only catalogue foods can be analysed, because the analysis needs their ingredients."><FoodPicker value={foods} onChange={setFoods} servingsOnly /></Field>
      <Field label={`Time of the meal: ${hour}:00`}><Slider value={hour} min={0} max={23} onChange={setHour} label="Meal hour" /></Field>
      <Field label="Eating speed"><Segmented label="Eating speed" value={speed} onChange={setSpeed} options={[{ value: 'slow', label: 'Slow' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Rushed' }]} /></Field>
      <SwitchRow label="Save the result to my prediction history" value={save} onChange={setSave} />
      <Btn icon="flask-outline" label={run.isPending ? 'Analysing' : 'Analyse this meal'} busy={run.isPending} disabled={!foods.length} onPress={() => run.mutate()} style={{ marginTop: 12 }} />

      <View style={{ marginTop: 22 }}>
        {!d && !run.isPending && (
          <View style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: c.line, borderRadius: 10, padding: 16, gap: 10 }}>
            {foods.length ? <Row wrap>{foods.map((f) => <FoodImageById key={f.foodId ?? f.name} foodId={f.foodId} size={52} />)}</Row> : <FoodImage food={null} size={72} />}
            <T tone="muted" size={14}>Pick some foods and press Analyse. Results show here, each with the reasons behind it.</T>
          </View>
        )}
        {run.isPending && <T tone="muted" size={14}>Running three models and the rule checks.</T>}
        {d && (
          <>
            <SevereNote text={d.severeSymptomNote} />
            <Sufficiency s={d.dataSufficiency} />
            {d.assumptions.length > 0 && <View style={{ marginBottom: 12 }}><T size={14} weight="600">Assumptions</T><Bullets items={d.assumptions} /></View>}
            {d.personal.pastExposures > 0 && <T size={14} style={{ marginBottom: 12 }}>You have logged {d.personal.pastExposures === 1 ? 'a meal' : `${d.personal.pastExposures} meals`} with these foods before. {d.personal.pastReactions} {d.personal.pastReactions === 1 ? 'was' : 'were'} followed by a symptom within 6 hours.</T>}
            <ModelResult title="Overall food reaction" result={d.reaction} />
            <ModelResult title="Bloating" result={d.bloating} />
            <ModelResult title="Digestion comfort" result={d.digestion} />
            <Panel>
              <T size={15} weight="600">Acidity-related symptoms</T>
              <T tone="muted" size={12}>{d.acidity.note} ({d.acidity.version})</T>
              <Row gap={8} style={{ alignItems: 'baseline', marginTop: 6 }}><Level v={d.acidity.level} /><T tone="muted" size={13} mono>{d.acidity.score} of {d.acidity.maxScore} points</T></Row>
              {d.acidity.factors.map((f: any) => <Row key={f.label} style={{ justifyContent: 'space-between', marginTop: 4 }}><T size={13} style={{ flex: 1 }}>{f.label} <T tone="muted" size={12}>{f.note}</T></T><T tone="muted" size={13} mono>+{f.points}</T></Row>)}
            </Panel>
            <Section title="What this cannot tell you"><Bullets items={d.reaction.limitations} /></Section>
            <Disclaimer />
          </>
        )}
      </View>
    </Screen>
  );
}
