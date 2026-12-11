import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { Btn, ErrorBlock, Loading, Panel, Row, Segmented, T } from '../components/ui';
import { errorMessage, get, post } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useRefreshAfterChange } from '../lib/data';
import { useTheme } from '../lib/theme';
import { useToast } from '../lib/toast';

// One-tap water buttons, on the Today and Water screens.
export function QuickWater() {
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const add = useMutation({
    mutationFn: (ml: number) => post('/hydration', { quantity: ml, unit: 'ml', recordedAt: new Date().toISOString() }),
    onSuccess: (_r, ml) => { notify(`${ml} ml added`); refresh(); },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  return (
    <Row wrap>
      {[150, 250, 500].map((ml) => <Btn key={ml} small variant="quiet" icon="water-outline" label={`${ml} ml`} disabled={add.isPending} onPress={() => add.mutate(ml)} accessibilityLabel={`Add ${ml} ml of water`} />)}
    </Row>
  );
}

export function RangePicker({ value, onChange, options = [7, 14, 30, 90] }: { value: number; onChange: (d: number) => void; options?: number[] }) {
  return <Segmented label="Date range" value={value} onChange={onChange} options={options.map((d) => ({ value: d, label: `${d} days` }))} />;
}

// Things that need attention, worked out from the user's own data. Nothing is sent from outside.
export function useNotifications() {
  const { user } = useAuth();
  const water = useQuery({ queryKey: ['water-schedule'], queryFn: () => get('/water-schedule') });
  const challenges = useQuery({ queryKey: ['challenges'], queryFn: () => get<any[]>('/challenges') });
  const items: { text: string; to: string }[] = [];
  if (user && !user.settings?.onboardingComplete && !user.isDemo) items.push({ text: 'Finish setting up your profile so suggestions fit your diet.', to: '/onboarding' });
  const due = water.data?.schedule?.filter((s: any) => s.due).length ?? 0;
  if (due) items.push({ text: `You are ${due} glass${due > 1 ? 'es' : ''} behind your water schedule today.`, to: '/water' });
  const active = challenges.data?.find((ch) => ch.status === 'active');
  const next = active?.days.find((d: any) => d.symptomScore == null);
  if (active && next) items.push({ text: `Reintroduction: log day ${next.day} for ${active.foodName}.`, to: '/reintroduction' });
  return items;
}

export function NotificationList() {
  const router = useRouter();
  const items = useNotifications();
  if (!items.length) return null;
  return (
    <View style={{ gap: 6, marginBottom: 16 }}>
      {items.map((n) => (
        <Btn key={n.text} variant="quiet" icon="notifications-outline" label={n.text} onPress={() => router.push(n.to as never)} style={{ justifyContent: 'flex-start' }} />
      ))}
    </View>
  );
}

interface Cell { day: string; records: number; kinds: string[]; maxSeverity: number }

// Each square is a day. The shade follows how many kinds of record were saved that day.
export function LoggingCalendar({ days = 182 }: { days?: number }) {
  const { c } = useTheme();
  const q = useQuery({ queryKey: ['logging-calendar', days], queryFn: () => get<{ days: Cell[]; activeDays: number; streak: number }>('/dashboard/logging-calendar', { days }) });
  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data) return <ErrorBlock error={q.error} onRetry={() => q.refetch()} />;
  const first = new Date(`${q.data.days[0].day}T12:00:00`);
  const pad = (first.getDay() + 6) % 7;
  const cells: (Cell | null)[] = [...Array(pad).fill(null), ...q.data.days];
  const weeks: (Cell | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  // Opacity of the square: more kinds of record that day, darker square.
  const strength = (x: Cell) => { const n = x.kinds.length; return n >= 5 ? 1 : n >= 3 ? 0.7 : n >= 2 ? 0.45 : 0.25; };
  return (
    <Panel pad={14}>
      <T tone="muted" size={13}>
        <T size={13} mono>{q.data.activeDays}</T> days with records in the last {Math.round(days / 30)} months.
        {q.data.streak > 1 ? <> Current streak <T size={13} mono>{q.data.streak}</T> days.</> : null}
      </T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}
        accessible accessibilityLabel={`Logging calendar: ${q.data.activeDays} active days, current streak ${q.data.streak} days`}>
        <View style={{ flexDirection: 'row', gap: 3 }}>
          {weeks.map((w, i) => (
            <View key={i} style={{ gap: 3 }}>
              {w.map((x, j) => {
                if (!x) return <View key={`pad-${j}`} style={{ width: 12, height: 12 }} />;
                return (
                  <View key={x.day} style={{ width: 12, height: 12, borderRadius: 2, backgroundColor: c.sunken, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                    {x.records > 0 && <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.primary, opacity: strength(x) }} />}
                    {x.maxSeverity >= 6 && <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.warn }} />}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
      <Row wrap gap={14} style={{ marginTop: 8 }}>
        <Row gap={4}><T tone="muted" size={11}>Fewer</T>{[0.25, 0.45, 0.7, 1].map((o) => <View key={o} style={{ width: 11, height: 11, borderRadius: 2, backgroundColor: c.primary, opacity: o }} />)}<T tone="muted" size={11}>More kinds logged</T></Row>
        <Row gap={4}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.warn }} /><T tone="muted" size={11}>Symptom 6/10 or worse</T></Row>
      </Row>
    </Panel>
  );
}
