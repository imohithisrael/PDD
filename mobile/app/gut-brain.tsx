import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, View } from 'react-native';
import { ChartCard, ScatterPlot } from '../src/components/charts';
import { Btn, Disclaimer, Panel, Row, Screen, Section, T } from '../src/components/ui';
import { errorMessage, post } from '../src/lib/api';
import { useRefreshAfterChange } from '../src/lib/data';
import { sentence } from '../src/lib/format';
import { alpha, useTheme } from '../src/lib/theme';
import { useToast } from '../src/lib/toast';

// Paced breathing: in for 4 seconds, hold for 4, out for 6. Offered as a short break, not as treatment.
const PHASES = [{ label: 'Breathe in', secs: 4, scale: 1 }, { label: 'Hold', secs: 4, scale: 1 }, { label: 'Breathe out', secs: 6, scale: 0.55 }];
const CYCLE = PHASES.reduce((s, p) => s + p.secs, 0);
const ROUNDS = 8;
function phaseAt(t: number) {
  let r = t % CYCLE;
  for (let i = 0; i < PHASES.length; i++) {
    if (r < PHASES[i].secs) return { index: i, left: PHASES[i].secs - r };
    r -= PHASES[i].secs;
  }
  return { index: 0, left: PHASES[0].secs };
}

function Breathing() {
  const { c } = useTheme();
  const [running, setRunning] = useState(false);
  const [t, setT] = useState(0);
  const [reduce, setReduce] = useState(false);
  const scale = useRef(new Animated.Value(0.8)).current;
  const round = Math.floor(t / CYCLE);
  const finished = round >= ROUNDS;
  const { index, left } = phaseAt(t);
  const p = PHASES[index];
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {}); }, []);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setT((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  useEffect(() => { if (finished) setRunning(false); }, [finished]);
  // A new phase starts the circle moving toward its size over the whole phase.
  const phaseStart = running && left === p.secs;
  useEffect(() => {
    if (!phaseStart || reduce) return;
    Animated.timing(scale, { toValue: p.scale, duration: p.secs * 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }).start();
  }, [phaseStart, index, reduce, p.scale, p.secs, scale]);
  useEffect(() => { if (!running) Animated.timing(scale, { toValue: 0.8, duration: 300, useNativeDriver: true }).start(); }, [running, scale]);
  return (
    <Panel>
      <View style={{ alignItems: 'center', height: 150, justifyContent: 'center' }}>
        <Animated.View style={{ width: 130, height: 130, borderRadius: 65, backgroundColor: alpha(c.secondary, 0.15), alignItems: 'center', justifyContent: 'center', transform: [{ scale }] }}>
          <T size={15} weight="500" style={{ textAlign: 'center' }}>{running ? `${p.label}\n${left}` : finished ? 'Done' : 'Ready'}</T>
        </Animated.View>
      </View>
      <T size={15} weight="600">Two-minute breathing break</T>
      <T tone="muted" size={13} style={{ marginTop: 4 }}>In for 4 seconds, hold for 4, out for 6, eight times. A slower out-breath is a common way to settle down when stress is high. Log your stress before and after if you want to see the difference.</T>
      <Row style={{ marginTop: 12 }}>
        <Btn label={running ? 'Pause' : finished ? 'Again' : t > 0 ? 'Resume' : 'Start'} onPress={() => { if (!running && (finished || t === 0)) setT(0); setRunning(!running); }} />
        <T tone="muted" size={13} mono>Round {Math.min(round + 1, ROUNDS)} of {ROUNDS}</T>
      </Row>
    </Panel>
  );
}

export default function GutBrain() {
  const { c } = useTheme();
  const router = useRouter();
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const [selected, setSelected] = useState(0);
  const run = useMutation({
    mutationFn: () => post('/ai/personalised-insights'),
    onSuccess: (r: any) => { notify(r.data.savedInsights ? `Analysis complete. ${r.data.savedInsights} insights saved.` : 'Analysis complete'); refresh(); },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  const d: any = run.data?.data;
  const available = d?.correlations.filter((x: any) => x.available) ?? [];
  const chosen = available[selected];
  return (
    <Screen title="Gut-brain" intro="Checks whether stress, mood, sleep and water move together with your digestive symptoms, using the days you logged both.">
      <Section title="Your correlations" style={{ marginTop: 0 }} right={<Btn small label={run.isPending ? 'Calculating' : d ? 'Recalculate' : 'Calculate'} busy={run.isPending} onPress={() => run.mutate()} />}>
        {!d ? <T tone="muted" size={14}>Press Calculate to analyse up to 90 days of records. Each pair needs at least 10 days with both values.</T> : (
          <View style={{ gap: 12 }}>
            <T tone="muted" size={13}>{d.observation.daysWithRecords} days with records, {d.observation.from} to {d.observation.to}.</T>
            <Panel pad={0}>
              {d.correlations.map((x: any, i: number) => {
                const idx = available.indexOf(x);
                const on = x.available && idx === selected;
                return (
                  <Pressable key={i} disabled={!x.available} onPress={() => setSelected(idx)} accessibilityRole="button" accessibilityState={{ selected: on }}
                    style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderColor: c.line, backgroundColor: on ? c.sunken : 'transparent' }}>
                    <T size={14} weight="600">{sentence(x.xLabel)} and {x.yLabel}</T>
                    <T tone="muted" size={13}>{x.available ? x.interpretation : x.reason}</T>
                    {x.available && (
                      <View style={{ marginTop: 8 }} accessible accessibilityLabel={`r ${x.r}, 95% range ${x.ci95[0]} to ${x.ci95[1]}, n ${x.n}`}>
                        <View style={{ height: 14, justifyContent: 'center' }}>
                          <View style={{ position: 'absolute', left: '50%', width: 1, height: 14, backgroundColor: c.line }} />
                          <View style={{ position: 'absolute', left: `${(x.ci95[0] + 1) * 50}%`, width: `${(x.ci95[1] - x.ci95[0]) * 50}%`, height: 4, borderRadius: 2, backgroundColor: alpha(c.secondary, 0.3) }} />
                          <View style={{ position: 'absolute', left: `${(x.r + 1) * 50}%`, marginLeft: -2, width: 4, height: 12, borderRadius: 2, backgroundColor: c.secondary }} />
                        </View>
                        <Row style={{ justifyContent: 'space-between', marginTop: 2 }}><T tone="muted" size={11}>-1</T><T tone="muted" size={11} mono>r = {x.r}, n = {x.n}</T><T tone="muted" size={11}>1</T></Row>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </Panel>
            {chosen && (
              <ChartCard title={`${sentence(chosen.xLabel)} against ${chosen.yLabel}, one dot per day`} summary={chosen.interpretation}>
                <ScatterPlot points={chosen.points} xLabel={sentence(chosen.xLabel)} yLabel={sentence(chosen.yLabel)} />
              </ChartCard>
            )}
            <T tone="muted" size={12}>A correlation shows two things moving together. It cannot show which one causes the other, or whether something else drives both.</T>
          </View>
        )}
      </Section>
      <Section title="Take a break"><Breathing /></Section>
      <Btn variant="ghost" label="Cravings can follow stress too. See your craving patterns" onPress={() => router.push('/cravings')} style={{ marginTop: 12, justifyContent: 'flex-start', paddingHorizontal: 0 }} />
      <Disclaimer />
    </Screen>
  );
}
