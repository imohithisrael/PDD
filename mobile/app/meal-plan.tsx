import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { FoodChip } from '../src/components/FoodChip';
import { Btn, Panel, QueryState, Screen, Sheet, SwitchRow, T } from '../src/components/ui';
import { MealForm } from '../src/features/forms';
import { get } from '../src/lib/api';
import { useAuth } from '../src/lib/auth';
import { useBadges, useFoods } from '../src/lib/data';
import { sentence } from '../src/lib/format';
import { useTheme } from '../src/lib/theme';
import type { Meal } from '../src/lib/types';

export default function MealPlan() {
  const { c } = useTheme();
  const { user } = useAuth();
  const lang = user?.preferences?.language;
  const [lowFodmap, setLowFodmap] = useState(false);
  const [excludeTriggers, setExcludeTriggers] = useState(true);
  const [variant, setVariant] = useState(0);
  const [logging, setLogging] = useState<any>(null);
  const badges = useBadges();
  const foods = useFoods();
  // The plan lists left-out foods by id; show their names.
  const nameOf = (id: string) => foods.data?.find((f) => f.id === id)?.name ?? id;
  const q = useQuery({ queryKey: ['meal-plan', lowFodmap, excludeTriggers, variant], queryFn: () => get('/meal-plan', { lowFodmap, excludeTriggers, variant }) });
  return (
    <Screen title="Meal planner" intro="A day of Indian meals from the GutGenome catalogue that fits your diet type. It can leave out your own trigger foods and switch to low-FODMAP foods only.">
      <SwitchRow label="Low-FODMAP foods only" value={lowFodmap} onChange={(v) => { setLowFodmap(v); setVariant(0); }} />
      <SwitchRow label="Leave out my likely trigger foods" value={excludeTriggers} onChange={setExcludeTriggers} />
      <Btn variant="quiet" icon="refresh" label="Another plan" onPress={() => setVariant(variant + 1)} style={{ alignSelf: 'flex-start', marginVertical: 12 }} />
      <QueryState query={q}>
        {(p: any) => (
          <>
            <View style={{ gap: 2, marginBottom: 12 }}>
              <T tone="muted" size={13}>Diet: {sentence(p.dietType)}</T>
              <T tone="muted" size={13} mono>About {p.dayTotals.kcal} kcal, {p.dayTotals.proteinG} g protein, {p.dayTotals.fibreG} g fibre, {p.plantCount} different plants</T>
              {p.excludedTriggers.length > 0 && <T tone="muted" size={13}>Left out: {p.excludedTriggers.map(nameOf).join(', ')}</T>}
              {excludeTriggers && !p.personalised && <T tone="muted" size={13}>Personal triggers are unavailable right now.</T>}
            </View>
            <Panel pad={0}>
              {p.meals.map((m: any, i: number) => (
                <View key={m.slot} style={{ padding: 14, borderTopWidth: i ? 1 : 0, borderColor: c.line, gap: 8 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View><T size={15} weight="600">{sentence(m.slot)}</T><T tone="muted" size={12} mono>around {m.suggestedTime}</T></View>
                    <Btn small variant="quiet" label="Log this meal" onPress={() => setLogging(m)} />
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {m.foods.map((f: any) => <FoodChip key={f.id} foodId={f.id} name={f.name} light={f.fodmapLight} badge={badges.data?.badges[f.id]?.badge} sub={lang === 'ta' ? f.names.ta : lang === 'hi' ? f.names.hi : undefined} />)}
                  </View>
                  <T tone="muted" size={12} mono>Meal score {m.mealScore}, {m.totals.kcal} kcal, {m.totals.fibreG} g fibre</T>
                </View>
              ))}
            </Panel>
            <T tone="muted" size={13} style={{ marginTop: 12 }}>{p.note}</T>
          </>
        )}
      </QueryState>
      <Sheet open={!!logging} onClose={() => setLogging(null)} title="Log a meal">
        {logging && <MealForm close={() => setLogging(null)} preset={{ foods: logging.foods.map((f: any) => ({ foodId: f.id, name: f.name, quantity: 1, unit: 'serving' })), category: logging.slot as Meal['mealCategory'] }} />}
      </Sheet>
    </Screen>
  );
}
