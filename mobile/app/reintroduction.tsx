import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { DateField } from '../src/components/DateField';
import { FodmapDots } from '../src/components/FoodChip';
import { FoodImageById } from '../src/components/FoodImage';
import { Btn, Confirm, ErrorBlock, Field, Input, Loading, Panel, Row, ScalePicker, Screen, Section, Select, T } from '../src/components/ui';
import { del, errorMessage, get, post } from '../src/lib/api';
import { useFoods, useRefreshAfterChange } from '../src/lib/data';
import { fmtDate, fmtDateTime, sentence } from '../src/lib/format';
import { alpha, useTheme } from '../src/lib/theme';
import { useToast } from '../src/lib/toast';

const VERDICT: Record<string, string> = { tolerated: 'Tolerated', 'tolerated-small-amounts': 'Tolerated in small amounts', 'not-tolerated': 'Not tolerated for now' };

function ActiveChallenge({ ch }: { ch: any }) {
  const { c } = useTheme();
  const next = ch.days.find((d: any) => d.symptomScore == null);
  const [score, setScore] = useState<number | undefined>();
  const [time, setTime] = useState(new Date());
  const [notes, setNotes] = useState('');
  const [stopping, setStopping] = useState(false);
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const log = useMutation({
    mutationFn: () => post(`/challenges/${ch._id}/days`, { day: next.day, eatenAt: time.toISOString(), symptomScore: score, notes: notes || undefined }),
    onSuccess: (r) => { notify(r.message); setScore(undefined); setNotes(''); refresh(); },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  const stop = useMutation({ mutationFn: () => post(`/challenges/${ch._id}/stop`), onSuccess: () => { notify('Challenge stopped'); setStopping(false); refresh(); }, onError: (e) => notify(errorMessage(e), 'error') });
  return (
    <Panel>
      <Row gap={10}><FoodImageById foodId={ch.foodId} size={48} /><View style={{ flex: 1 }}><T size={17} weight="600">Testing {ch.foodName}</T><T tone="muted" size={12}>Started {fmtDate(ch.startDate)}</T></View></Row>
      <Row gap={6} style={{ marginTop: 12 }}>
        {ch.days.map((d: any) => {
          const done = d.symptomScore != null;
          const isNext = d.day === next?.day;
          return (
            <View key={d.day} style={{ flex: 1, borderWidth: 1, borderRadius: 6, padding: 8, borderColor: done ? alpha(c.good, 0.5) : isNext ? c.secondary : c.line, backgroundColor: done ? alpha(c.good, 0.1) : isNext ? alpha(c.secondary, 0.06) : 'transparent' }}>
              <Row gap={4}><T size={13} weight="600">Day {d.day}</T>{done && <Ionicons name="checkmark" size={14} color={c.good} />}</Row>
              <T tone="muted" size={12} mono>{d.servings} serving</T>
              {done && <T size={11} mono>Symptoms {d.symptomScore}/10</T>}
            </View>
          );
        })}
      </Row>
      {next && (
        <View style={{ marginTop: 16, borderTopWidth: 1, borderColor: c.line, paddingTop: 14 }}>
          <T size={14} style={{ marginBottom: 12 }}>Today: eat <T size={14} weight="600">{next.servings} serving of {ch.foodName}</T> with an otherwise usual meal. Over the next few hours, note how you feel, then score it here.</T>
          <Field label={`How were your symptoms after day ${next.day}?`}><ScalePicker label="Symptom score" min={0} max={10} value={score} onChange={setScore} low="Felt fine" high="Very bad" /></Field>
          <Field label="When you ate it"><DateField label="When you ate it" value={time} onChange={setTime} maximumDate={new Date(Date.now() + 60_000)} /></Field>
          <Field label="Notes"><Input value={notes} maxLength={300} onChangeText={setNotes} accessibilityLabel="Notes" /></Field>
          <Row>
            <Btn label={`Save day ${next.day}`} disabled={score == null} busy={log.isPending} onPress={() => log.mutate()} />
            <Btn label="Stop challenge" variant="ghost" onPress={() => setStopping(true)} />
          </Row>
          <T tone="muted" size={12} style={{ marginTop: 10 }}>If symptoms reach 5 or more, the challenge ends early with a verdict. Wait until symptoms settle before testing another food.</T>
        </View>
      )}
      <Confirm open={stopping} title="Stop this challenge?" confirmLabel="Stop" onCancel={() => setStopping(false)} onConfirm={() => stop.mutate()} busy={stop.isPending}>It will be kept in your history without a verdict.</Confirm>
    </Panel>
  );
}

export default function Reintroduction() {
  const { c } = useTheme();
  const challenges = useQuery({ queryKey: ['challenges'], queryFn: () => get<any[]>('/challenges') });
  const foods = useFoods();
  const [foodId, setFoodId] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const start = useMutation({ mutationFn: () => post('/challenges', { foodId }), onSuccess: () => { notify('Challenge started'); setFoodId(''); refresh(); }, onError: (e) => notify(errorMessage(e), 'error') });
  const remove = useMutation({ mutationFn: (id: string) => del(`/challenges/${id}`), onSuccess: () => { notify('Challenge deleted'); setDeleting(null); refresh(); }, onError: (e) => notify(errorMessage(e), 'error') });
  const active = challenges.data?.find((x) => x.status === 'active');
  const past = challenges.data?.filter((x) => x.status !== 'active') ?? [];
  const candidates = (foods.data ?? []).filter((f) => f.fodmapLight !== 'green').sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Screen title="Reintroduction" intro="Test one food over three days, with a half serving, then one, then one and a half. You score your symptoms each day and get a personal verdict."
      onRefresh={() => challenges.refetch()} refreshing={challenges.isRefetching}>
      {challenges.isLoading ? <Loading /> : challenges.isError ? <ErrorBlock error={challenges.error} onRetry={() => challenges.refetch()} /> : (
        <>
          {active ? <ActiveChallenge ch={active} /> : (
            <Panel>
              <T size={15} weight="600">Start a challenge</T>
              <T tone="muted" size={13} style={{ marginTop: 4, marginBottom: 12 }}>Pick a food you have been avoiding or are unsure about. Amber and red foods are listed, since green foods rarely need testing. Keep the rest of your meals steady during the three days.</T>
              <Select label="Food to test" value={foodId} onChange={setFoodId} placeholder="Choose a food" options={candidates.map((f) => ({ value: f.id, label: f.name, sub: `${f.fodmapLight} FODMAP (est.)` }))} />
              <Btn label="Start" disabled={!foodId} busy={start.isPending} onPress={() => start.mutate()} style={{ marginTop: 10, alignSelf: 'flex-start' }} />
            </Panel>
          )}
          <Section title="Past challenges">
            {past.length ? (
              <Panel pad={0}>
                {past.map((x, i) => (
                  <View key={x._id} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderColor: c.line, gap: 4 }}>
                    <Row gap={8}>
                      <FoodImageById foodId={x.foodId} size={32} />
                      {foods.data && <FodmapDots light={foods.data.find((f) => f.id === x.foodId)?.fodmapLight ?? 'green'} />}
                      <T size={14} weight="600" style={{ flex: 1 }}>{x.foodName}</T>
                      <Btn small variant="ghost" label="Delete" onPress={() => setDeleting(x._id)} />
                    </Row>
                    <T size={14} tone={x.verdict === 'not-tolerated' ? 'danger' : x.verdict === 'tolerated' ? 'good' : 'ink'}>{x.verdict ? VERDICT[x.verdict] : sentence(x.status)}</T>
                    {x.verdictNote ? <T tone="muted" size={13}>{x.verdictNote}</T> : null}
                    {x.completedAt ? <T tone="muted" size={12}>{fmtDateTime(x.completedAt)}</T> : null}
                  </View>
                ))}
              </Panel>
            ) : <T tone="muted" size={14}>No finished challenges yet.</T>}
          </Section>
          <T tone="muted" size={12} style={{ marginTop: 16 }}>Modelled on the reintroduction step of the low-FODMAP approach developed at Monash University. A dietitian can tailor the foods and amounts to you. The verdict is a personal guide, not a test result.</T>
        </>
      )}
      <Confirm open={!!deleting} title="Delete this challenge?" onCancel={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting)} busy={remove.isPending}>This removes it from your history.</Confirm>
    </Screen>
  );
}
