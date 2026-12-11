import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { useBadges, useFoods } from '../lib/data';
import { CATEGORY_LABELS, rankFoods } from '../lib/foodSearch';
import { useTheme } from '../lib/theme';
import type { Food } from '../lib/types';
import { FodmapDots, PersonalBadge } from './FoodChip';
import { FoodImage } from './FoodImage';
import { IconBtn, Input, Segmented, T } from './ui';

export interface PickedFood { foodId?: string; name: string; quantity: number; unit: 'serving' | 'g' | 'ml' | 'piece' | 'cup' }

export const foodLocalName = (f: Food, lang?: string) => (lang === 'ta' ? f.names.ta : lang === 'hi' ? f.names.hi : null);

// Search the catalogue in English, Tamil or Hindi, then adjust servings. One-off foods are allowed too.
export function FoodPicker({ value, onChange, servingsOnly = false }: { value: PickedFood[]; onChange: (v: PickedFood[]) => void; servingsOnly?: boolean }) {
  const { c } = useTheme();
  const foods = useFoods();
  const badges = useBadges();
  const { user } = useAuth();
  const lang = user?.preferences?.language;
  const [q, setQ] = useState('');
  const byId = useMemo(() => new Map((foods.data ?? []).map((f) => [f.id, f])), [foods.data]);
  const results = useMemo(() => (q.trim() ? rankFoods(foods.data ?? [], q).slice(0, 8) : []), [q, foods.data]);

  const add = (f: Food) => {
    if (!value.some((v) => v.foodId === f.id)) onChange([...value, { foodId: f.id, name: f.name, quantity: 1, unit: 'serving' }]);
    setQ('');
  };
  const addCustom = () => {
    const name = q.trim();
    if (name) onChange([...value, { name, quantity: 1, unit: 'serving' }]);
    setQ('');
  };
  const update = (i: number, patch: Partial<PickedFood>) => onChange(value.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const stepOf = (v: PickedFood) => (v.unit === 'serving' ? 0.5 : 10);

  return (
    <View>
      <View style={{ justifyContent: 'center' }}>
        <Ionicons name="search" size={16} color={c.muted} style={{ position: 'absolute', left: 12, zIndex: 1 }} />
        <Input value={q} onChangeText={setQ} placeholder="Search: dosa, தயிர், पोहा, cola" accessibilityLabel="Search foods" autoCorrect={false} style={{ paddingLeft: 34 }}
          returnKeyType="done" onSubmitEditing={() => (results[0] ? add(results[0]) : servingsOnly ? undefined : addCustom())} />
      </View>

      {q.trim() ? (
        <View style={[styles.box, { borderColor: c.line, backgroundColor: c.surface, marginTop: 6 }]} accessibilityLabel="Matching foods">
          {results.map((f) => (
            <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={`Add ${f.name}`} onPress={() => add(f)}
              style={({ pressed }) => [styles.row, { borderColor: c.line, backgroundColor: pressed ? c.sunken : 'transparent' }]}>
              <FoodImage food={f} size={36} />
              <FodmapDots light={f.fodmapLight} />
              <View style={{ flex: 1 }}>
                <T size={14}>{f.name}{foodLocalName(f, lang) ? <T tone="muted" size={14}>  {foodLocalName(f, lang)}</T> : null}</T>
                <T tone="muted" size={12}>{f.custom ? 'Saved food' : CATEGORY_LABELS[f.category] ?? f.category} · {f.serving}</T>
              </View>
            </Pressable>
          ))}
          {results.length === 0 && <T tone="muted" size={13} style={{ padding: 10 }}>No food in the catalogue matches "{q.trim()}".</T>}
          {!servingsOnly && (
            <Pressable accessibilityRole="button" onPress={addCustom} style={{ padding: 12 }}>
              <T tone="secondary" size={13}>Add "{q.trim()}" as a one-off food (no nutrition data)</T>
            </Pressable>
          )}
        </View>
      ) : null}

      {value.length > 0 && (
        <View style={[styles.box, { borderColor: c.line, backgroundColor: c.surface, marginTop: 10 }]}>
          {value.map((v, i) => {
            const f = v.foodId ? byId.get(v.foodId) : undefined;
            const badge = v.foodId ? badges.data?.badges[v.foodId]?.badge : undefined;
            return (
              <View key={`${v.foodId ?? v.name}-${i}`} style={[styles.picked, { borderColor: c.line, borderBottomWidth: i === value.length - 1 ? 0 : StyleSheet.hairlineWidth }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <FoodImage food={f} size={36} />
                  {f && <FodmapDots light={f.fodmapLight} />}
                  <View style={{ flex: 1 }}>
                    <T size={14}>{v.name}</T>
                    <T tone="muted" size={12}>{f ? `1 serving = ${f.serving}${f.custom ? ' (saved food)' : ''}` : 'One-off food, no nutrition data'}</T>
                    {badge ? <View style={{ marginTop: 3 }}><PersonalBadge badge={badge} /></View> : null}
                  </View>
                  <IconBtn icon="close" label={`Remove ${v.name}`} tone="muted" onPress={() => onChange(value.filter((_, j) => j !== i))} />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, marginLeft: 46, flexWrap: 'wrap' }}>
                  <IconBtn icon="remove-circle-outline" label={`Less ${v.name}`} tone="secondary" onPress={() => update(i, { quantity: Math.max(stepOf(v), +(v.quantity - stepOf(v)).toFixed(2)) })} />
                  <Input value={String(v.quantity)} keyboardType="decimal-pad" accessibilityLabel={`Amount of ${v.name}`}
                    onChangeText={(t) => update(i, { quantity: Number(t.replace(',', '.')) || 0 })} style={{ width: 64, textAlign: 'center', minHeight: 36, paddingVertical: 6 }} />
                  <IconBtn icon="add-circle-outline" label={`More ${v.name}`} tone="secondary" onPress={() => update(i, { quantity: +(v.quantity + stepOf(v)).toFixed(2) })} />
                  {servingsOnly ? <T tone="muted" size={13}>serving</T> : (
                    <Segmented label={`Unit for ${v.name}`} value={v.unit} onChange={(u) => update(i, { unit: u })}
                      options={[{ value: 'serving', label: 'serving' }, { value: 'g', label: 'g' }, { value: 'ml', label: 'ml' }]} />
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 8, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  picked: { paddingHorizontal: 10, paddingVertical: 10 },
});
