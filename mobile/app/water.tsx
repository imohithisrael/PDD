import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { BarChart, ChartCard } from '../src/components/charts';
import { Meter, Panel, QueryState, Screen, Section, T } from '../src/components/ui';
import { WaterForm } from '../src/features/forms';
import { RecordList } from '../src/features/RecordList';
import { QuickWater } from '../src/features/widgets';
import { get } from '../src/lib/api';
import { useAuth } from '../src/lib/auth';
import { fmtDateTime } from '../src/lib/format';
import { alpha, useTheme } from '../src/lib/theme';

export default function Water() {
  const { c } = useTheme();
  const { preferences } = useAuth();
  const schedule = useQuery({ queryKey: ['water-schedule'], queryFn: () => get('/water-schedule') });
  const analytics = useQuery({ queryKey: ['analytics', 14], queryFn: () => get('/dashboard/analytics', { days: 14 }) });
  const units = preferences?.units ?? 'ml';
  const show = (ml: number) => (units === 'l' ? `${(ml / 1000).toFixed(2)} L` : `${ml} ml`);
  const a: any = analytics.data;
  return (
    <Screen title="Water" intro="Track water against your own goal. Needs vary with weather, activity and health, so the goal is yours to set in settings."
      onRefresh={() => { schedule.refetch(); analytics.refetch(); }} refreshing={schedule.isRefetching}>
      <QueryState query={schedule}>
        {(s: any) => (
          <>
            <Panel>
              <T tone="muted" size={13}>Today</T>
              <T size={28} weight="700" mono>{show(s.todayMl)} <T tone="muted" size={15} weight="400">of {show(s.goalMl)}</T></T>
              <View style={{ marginTop: 10, flexDirection: 'row' }}><Meter value={s.todayMl} max={s.goalMl} label="Water today against goal" tone={s.todayMl >= s.goalMl ? 'good' : 'secondary'} /></View>
              <View style={{ marginTop: 14 }}><QuickWater /></View>
              {s.suggestedGoalMl && s.suggestedGoalMl !== s.goalMl ? <T tone="muted" size={12} style={{ marginTop: 12 }}>From your weight and activity, a starting goal of about {show(s.suggestedGoalMl)} would fit. {s.note}</T> : null}
            </Panel>
            <Section title="Today's schedule">
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {s.schedule.map((slot: any) => {
                  const tone = slot.done ? c.good : slot.due ? c.warn : c.line;
                  return (
                    <View key={slot.time} style={{ width: '31.5%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 8, borderColor: slot.done || slot.due ? alpha(tone, 0.5) : c.line, backgroundColor: slot.done || slot.due ? alpha(tone, 0.1) : c.surface }}>
                      <T size={13} mono>{slot.time}</T>
                      {slot.done ? <Ionicons name="checkmark" size={15} color={c.good} accessibilityLabel="Done" /> : <T tone="muted" size={11} mono>{slot.ml} ml</T>}
                    </View>
                  );
                })}
              </View>
              <View style={{ marginTop: 12, gap: 4 }}>{s.tips.map((t: string) => <T key={t} tone="muted" size={13}>{t}</T>)}</View>
            </Section>
          </>
        )}
      </QueryState>
      {a && (
        <Section title="Last 14 days">
          <ChartCard title="Water per day" summary={`Daily water over 14 days against a goal of ${a.hydrationGoalMl} ml`}>
            <BarChart data={a.series} x="day" y="waterMl" refLine={{ y: a.hydrationGoalMl, label: 'Goal' }} />
          </ChartCard>
        </Section>
      )}
      <Section title="History">
        <RecordList<any>
          endpoint="/hydration" queryKey="hydration" label="water entries" addLabel="Add water" emptyPicture="soda-water"
          emptyText="Add a glass to get started."
          renderForm={(p) => <WaterForm {...p} units={units} />}
          renderRow={(w) => (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingRight: 8 }}>
              <T tone="muted" size={14}>{fmtDateTime(w.recordedAt)}</T>
              <T size={14} mono>{show(w.quantityMl)}</T>
            </View>
          )}
        />
      </Section>
    </Screen>
  );
}
