import { useState } from 'react';
import { View } from 'react-native';
import { FoodChip, fodmapFromLevel } from '../src/components/FoodChip';
import { Btn, Field, Input, Row, Screen, Select, Sheet, T } from '../src/components/ui';
import { MealForm } from '../src/features/forms';
import { RecordList } from '../src/features/RecordList';
import { useBadges } from '../src/lib/data';
import { MEAL_CATEGORIES, fmtDateTime, sentence } from '../src/lib/format';
import type { Meal } from '../src/lib/types';

export default function Meals() {
  const badges = useBadges();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [again, setAgain] = useState<Meal | null>(null);
  const params = { q: q || undefined, mealCategory: category || undefined };
  return (
    <Screen title="Meals" intro="Every meal you have logged. Each food shows its estimated FODMAP level, and your personal badge once there is enough data.">
      <Row gap={8} style={{ marginBottom: 12, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}><Input value={q} onChangeText={setQ} placeholder="Search foods" accessibilityLabel="Search meals by food" /></View>
        <View style={{ width: 130 }}>
          <Select label="Meal" value={category} onChange={setCategory} options={[{ value: '', label: 'All meals' }, ...MEAL_CATEGORIES.map((x) => ({ value: x, label: sentence(x) }))]} />
        </View>
      </Row>
      <RecordList<Meal>
        endpoint="/meals" queryKey="meals" params={params} label="meals" addLabel="Log a meal" emptyPicture="other"
        emptyText={q || category ? 'No meals match these filters.' : 'Log what you ate, and GutGenome will start building your patterns.'}
        renderForm={(p) => <MealForm {...p} />}
        renderRow={(m) => (
          <View style={{ gap: 6 }}>
            <Row gap={6}>
              <T size={14} weight="600">{sentence(m.mealCategory)}</T>
              <T tone="muted" size={13}>{fmtDateTime(m.mealTime)}</T>
            </Row>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {m.foodItems.map((f, i) => (
                <FoodChip key={i} foodId={f.foodId} name={f.name} light={f.foodId ? fodmapFromLevel(f.fodmap) : undefined} badge={f.foodId ? badges.data?.badges[f.foodId]?.badge : undefined}
                  sub={f.quantity !== 1 || f.unit !== 'serving' ? `x${f.quantity}${f.unit === 'serving' ? '' : ` ${f.unit}`}` : undefined} />
              ))}
            </View>
            <Row gap={12}>
              <T tone="muted" size={12} mono>Meal score {m.mealScore ?? '-'}</T>
              <T tone="muted" size={12} mono>{m.nutritionalEstimates?.kcal ?? '-'} kcal (est.)</T>
              <Btn small variant="ghost" icon="repeat-outline" label="Again" onPress={() => setAgain(m)} accessibilityLabel={`Log this ${m.mealCategory} again`} style={{ paddingHorizontal: 4, minHeight: 28, paddingVertical: 2 }} />
            </Row>
          </View>
        )}
      />
      <T tone="muted" size={12} style={{ marginTop: 14 }}>Meal score (0 to 100) adds up food quality, plant variety, fibre, protein and portion size. The model card lists the exact points. Nutrition values are estimates.</T>
      <Sheet open={!!again} onClose={() => setAgain(null)} title="Log the same meal again">
        {again && <MealForm close={() => setAgain(null)} preset={{ category: again.mealCategory, foods: again.foodItems.map((f) => ({ foodId: f.foodId, name: f.name, quantity: f.quantity, unit: f.unit as any })) }} />}
      </Sheet>
    </Screen>
  );
}
