import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { EmptyState, Meter, Note, Panel, QueryState, Row, Screen, Section, T } from '../src/components/ui';
import { RangePicker } from '../src/features/widgets';
import { get } from '../src/lib/api';
import { alpha, useTheme } from '../src/lib/theme';

const GROUPS = ['Cereals and millets', 'Pulses', 'Vegetables', 'Fruit', 'Milk and curd', 'Nuts and seeds', 'Fermented foods', 'Egg, fish and meat'];

export default function Nutrients() {
  const { c } = useTheme();
  const [days, setDays] = useState(7);
  const q = useQuery({ queryKey: ['nutrients', days], queryFn: () => get('/nutrients', { days }) });
  return (
    <Screen title="Nutrients" intro="Estimated daily intake from the meals you logged, next to reference values for healthy adults." onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <RangePicker value={days} onChange={setDays} options={[7, 14, 30]} />
      <View style={{ height: 14 }} />
      <QueryState query={q} isEmpty={(d: any) => d.loggedDays === 0} empty={<EmptyState title="No meals in this period" picture="other">Log meals from the catalogue to see nutrient estimates.</EmptyState>}>
        {(d: any) => (
          <>
            <T tone="muted" size={14} style={{ marginBottom: 12 }}>
              Average over {d.loggedDays} day{d.loggedDays > 1 ? 's' : ''} with meals. About {d.kcalPerDay} kcal a day.
              {d.customItemsWithoutData > 0 ? ` ${d.customItemsWithoutData} custom food${d.customItemsWithoutData > 1 ? 's have' : ' has'} no nutrition data and add nothing here.` : ''}
            </T>
            <Panel pad={0}>
              {d.nutrients.map((n: any, i: number) => (
                <View key={n.key} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderColor: c.line, gap: 6 }}>
                  <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <View style={{ flex: 1 }}><T size={14} weight="500">{n.label}</T><T tone="muted" size={12}>{n.referenceNote}</T></View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <T size={14} mono>{n.averagePerDay} {n.unit}</T>
                      <T tone="muted" size={12} mono>ref {n.reference[0] === n.reference[1] ? n.reference[0] : `${n.reference[0]} to ${n.reference[1]}`} {n.unit}</T>
                    </View>
                  </Row>
                  <Row><Meter value={Math.min(n.percentOfLower, 150)} max={150} label={`${n.label} ${n.percentOfLower}%`} tone={n.percentOfLower < 70 ? 'warn' : 'secondary'} /><T size={12} mono style={{ width: 44, textAlign: 'right' }}>{n.percentOfLower}%</T></Row>
                </View>
              ))}
            </Panel>
            <T tone="muted" size={12} style={{ marginTop: 6 }}>{d.source}</T>
            <Section title="Dietary diversity" description={`${d.diversity.distinctFoods} different foods, covering ${d.diversity.groupCount} of ${d.diversity.groupTotal} food groups.`}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {GROUPS.map((g) => {
                  const on = d.diversity.foodGroups.includes(g);
                  return <View key={g} style={{ borderWidth: 1, borderStyle: on ? 'solid' : 'dashed', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5, borderColor: on ? alpha(c.secondary, 0.5) : c.line, backgroundColor: on ? alpha(c.secondary, 0.1) : 'transparent' }}><T size={13} tone={on ? 'ink' : 'muted'}>{g}</T></View>;
                })}
              </View>
            </Section>
            <Note style={{ marginTop: 18 }}><T tone="muted" size={12}>{d.caveat} If you are worried about a deficiency, a doctor can order a blood test.</T></Note>
          </>
        )}
      </QueryState>
    </Screen>
  );
}
