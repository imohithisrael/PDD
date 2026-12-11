import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FodmapDots, LIGHT_TEXT, PersonalBadge } from '../src/components/FoodChip';
import { FoodImage } from '../src/components/FoodImage';
import { Btn, ErrorBlock, Input, Loading, Panel, Row, Screen, Select, Sheet, SheetBody, T } from '../src/components/ui';
import { useBadges, useFoods } from '../src/lib/data';
import { CATEGORY_GROUPS, CATEGORY_LABELS, REGION_LABELS, rankFoods } from '../src/lib/foodSearch';
import { sentence } from '../src/lib/format';
import { useTheme } from '../src/lib/theme';
import type { Food } from '../src/lib/types';

const NUTRIENTS: [keyof Food['nutrition'], string][] = [['kcal', 'kcal'], ['proteinG', 'Protein g'], ['fibreG', 'Fibre g'], ['ironMg', 'Iron mg'], ['calciumMg', 'Calcium mg'], ['vitaminCMg', 'Vitamin C mg']];
const CATEGORY_OPTIONS = [
  { value: '', label: 'All types of food' },
  ...Object.entries(CATEGORY_GROUPS).flatMap(([group, cats]) => [{ value: `group:${group}`, label: `All ${group.toLowerCase()}`, group }, ...cats.map((x) => ({ value: x, label: CATEGORY_LABELS[x], group }))]),
];

export default function FoodGuide() {
  const { c } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const foods = useFoods();
  const badges = useBadges();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [region, setRegion] = useState('');
  const [diet, setDiet] = useState('');
  const [light, setLight] = useState('');
  const [compare, setCompare] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);

  const inCategory = (x: string) => !category || (category.startsWith('group:') ? CATEGORY_GROUPS[category.slice(6)]?.includes(x) : x === category);
  const rows = useMemo(
    () => rankFoods(foods.data ?? [], q, (f) => inCategory(f.category) && (!region || f.region === region) && (!diet || f.diet === diet) && (!light || f.fodmapLight === light)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [foods.data, q, region, diet, light, category],
  );
  const compared = (foods.data ?? []).filter((f) => compare.includes(f.id));
  const toggle = (id: string) => setCompare((x) => (x.includes(id) ? x.filter((y) => y !== id) : x.length >= 3 ? x : [...x, id]));

  const header = (
    <View style={{ gap: 8, marginBottom: 12 }}>
      <T tone="muted" size={14}>Meals, snacks, sweets, fruit and drinks from across India, with Tamil and Hindi names, serving size, estimated nutrition and estimated FODMAP level. Tick up to three foods to compare them.</T>
      <Input value={q} onChangeText={setQ} placeholder="Search: dosa, தயிர், पोहा, cola" accessibilityLabel="Search foods" autoCorrect={false} />
      <Select label="Type of food" value={category} onChange={setCategory} options={CATEGORY_OPTIONS} />
      <Row gap={8}>
        <View style={{ flex: 1 }}><Select label="Region" value={region} onChange={setRegion} options={[{ value: '', label: 'All regions' }, ...Object.entries(REGION_LABELS).map(([v, l]) => ({ value: v, label: l }))]} /></View>
        <View style={{ flex: 1 }}><Select label="Diet" value={diet} onChange={setDiet} options={[{ value: '', label: 'All diets' }, { value: 'vegan', label: 'Vegan' }, { value: 'vegetarian', label: 'Vegetarian' }, { value: 'eggetarian', label: 'Egg' }, { value: 'non-vegetarian', label: 'Non-vegetarian' }]} /></View>
      </Row>
      <Select label="FODMAP level" value={light} onChange={setLight} options={[{ value: '', label: 'Any FODMAP level' }, { value: 'green', label: 'Low (green)' }, { value: 'amber', label: 'Medium (amber)' }, { value: 'red', label: 'High (red)' }]} />
      <Row style={{ justifyContent: 'space-between' }}>
        <T tone="muted" size={13}><T size={13} mono>{rows.length}</T> of <T size={13} mono>{foods.data?.length ?? 0}</T> foods</T>
        <Btn small variant="ghost" icon="add" label="Add your own food" onPress={() => router.push('/my-foods')} />
      </Row>
    </View>
  );

  return (
    <Screen title="Food guide" scroll={false}>
      {foods.isLoading ? <Loading /> : foods.isError ? <ErrorBlock error={foods.error} onRetry={() => foods.refetch()} /> : (
        <FlatList
          data={rows}
          keyExtractor={(f) => f.id}
          ListHeaderComponent={header}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + (compare.length ? 90 : 30) }}
          ListEmptyComponent={<Panel><T tone="muted" size={14}>No foods match. Try another search or clear a filter, or save it as your own food.</T></Panel>}
          ListFooterComponent={<T tone="muted" size={12} style={{ marginTop: 12 }}>Nutrition values are rounded estimates per listed serving; recipes vary from home to home. FODMAP levels are estimated from main ingredients, since few Indian dishes have been lab tested.</T>}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          renderItem={({ item: f }) => {
            const badge = badges.data?.badges[f.id]?.badge;
            const on = compare.includes(f.id);
            return (
              <View style={{ flexDirection: 'row', gap: 12, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: on ? c.secondary : c.line, backgroundColor: c.surface }}>
                <FoodImage food={f} size={84} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Row style={{ alignItems: 'flex-start' }}>
                    <T size={15} weight="600" style={{ flex: 1 }}>{f.name}</T>
                    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: !on && compare.length >= 3 }} accessibilityLabel={`Compare ${f.name}`} hitSlop={8}
                      onPress={() => toggle(f.id)} disabled={!on && compare.length >= 3}>
                      <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? c.secondary : !on && compare.length >= 3 ? c.line : c.muted} />
                    </Pressable>
                  </Row>
                  {[f.names.ta, f.names.hi].some(Boolean) ? <T tone="muted" size={12} numberOfLines={1}>{[f.names.ta, f.names.hi].filter(Boolean).join(' · ')}</T> : null}
                  <T tone="muted" size={12}>{f.custom ? 'Your saved food' : CATEGORY_LABELS[f.category]} · {f.serving}</T>
                  <T size={12} mono>{f.nutrition.kcal} kcal · {f.nutrition.proteinG} g protein · {f.nutrition.fibreG} g fibre</T>
                  <Row gap={6} wrap style={{ marginTop: 2 }}>
                    <FodmapDots light={f.fodmapLight} /><T tone="muted" size={12}>{LIGHT_TEXT[f.fodmapLight]}</T>
                    {badge && badge !== 'not-enough-data' ? <PersonalBadge badge={badge} /> : null}
                  </Row>
                </View>
              </View>
            );
          }}
        />
      )}
      {compare.length > 0 && (
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 12, flexDirection: 'row', gap: 8, padding: 10, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, elevation: 4 }}>
          <Btn label={`Compare ${compare.length}`} icon="git-compare-outline" onPress={() => setComparing(true)} style={{ flex: 1 }} />
          <Btn label="Clear" variant="quiet" onPress={() => setCompare([])} />
        </View>
      )}
      <Sheet open={comparing} onClose={() => setComparing(false)} title="Comparing per serving">
        <SheetBody>
          <Row gap={8} style={{ alignItems: 'flex-start' }}>
            <View style={{ width: 88 }} />
            {compared.map((f) => (
              <View key={f.id} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                <FoodImage food={f} size={52} />
                <T size={13} weight="600" style={{ textAlign: 'center' }}>{f.name}</T>
                <T tone="muted" size={11} style={{ textAlign: 'center' }}>{f.serving}</T>
              </View>
            ))}
          </Row>
          {NUTRIENTS.map(([k, label]) => {
            const max = Math.max(...compared.map((f) => f.nutrition[k]));
            return (
              <Row key={k} gap={8} style={{ paddingVertical: 9, borderTopWidth: 1, borderColor: c.line }}>
                <T size={13} style={{ width: 88 }}>{label}</T>
                {compared.map((f) => {
                  const top = f.nutrition[k] === max && compared.length > 1;
                  return <T key={f.id} size={14} mono weight={top ? '700' : '400'} tone={top ? 'primary' : 'ink'} style={{ flex: 1, textAlign: 'center' }}>{f.nutrition[k]}</T>;
                })}
              </Row>
            );
          })}
          <Row gap={8} style={{ paddingVertical: 9, borderTopWidth: 1, borderColor: c.line }}>
            <T size={13} style={{ width: 88 }}>FODMAP (est.)</T>
            {compared.map((f) => <T key={f.id} size={13} style={{ flex: 1, textAlign: 'center' }}>{sentence(f.fodmapLight)}</T>)}
          </Row>
        </SheetBody>
      </Sheet>
    </Screen>
  );
}
