import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';
import { FodmapDots, PersonalBadge } from '../src/components/FoodChip';
import { FoodImage } from '../src/components/FoodImage';
import { Bullets, Disclaimer, Panel, QueryState, Row, Screen, Section, T } from '../src/components/ui';
import { get } from '../src/lib/api';
import { useAuth } from '../src/lib/auth';
import { sentence } from '../src/lib/format';
import { useTheme } from '../src/lib/theme';

export default function Probiotics() {
  const { c } = useTheme();
  const { user } = useAuth();
  const lang = user?.preferences?.language;
  const q = useQuery({ queryKey: ['probiotics'], queryFn: () => get('/recommendations/probiotic') });
  return (
    <Screen title="Probiotic foods" intro="Everyday fermented foods from Indian kitchens, filtered by your diet type and ranked using your own reactions. Each one says why it is on the list.">
      <QueryState query={q}>
        {(d: any) => (
          <>
            <T tone="muted" size={14} style={{ marginBottom: 12 }}>Diet: {sentence(d.dietType)}. {d.personalNote}</T>
            <Panel pad={0}>
              {d.suggestions.map((s: any, i: number) => (
                <View key={s.id} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderColor: c.line, gap: 8 }}>
                  <Row gap={12} style={{ alignItems: 'flex-start' }}>
                    <FoodImage food={{ id: s.id, category: s.category ?? 'other' }} size={56} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Row gap={6}><FodmapDots light={s.fodmapLight} /><T size={15} weight="600">{s.name}</T></Row>
                      {lang && lang !== 'en' ? <T tone="muted" size={13}>{lang === 'ta' ? s.names.ta : s.names.hi}</T> : null}
                      <T tone="muted" size={12}>{s.serving}</T>
                      {s.personalBadge !== 'not-enough-data' && <PersonalBadge badge={s.personalBadge} />}
                    </View>
                  </Row>
                  <Bullets items={s.why} tone="ink" />
                </View>
              ))}
            </Panel>
            {d.leftOut.length > 0 && (
              <Section title="Left out for you">
                {d.leftOut.map((l: any) => <T key={l.id} size={14} style={{ marginBottom: 4 }}><T size={14} weight="600">{l.name}</T>: <T tone="muted" size={14}>{l.reason}</T></T>)}
              </Section>
            )}
            <T tone="muted" size={13} style={{ marginTop: 16 }}>{d.note} GutGenome does not recommend supplements.</T>
            <Disclaimer />
          </>
        )}
      </QueryState>
    </Screen>
  );
}
