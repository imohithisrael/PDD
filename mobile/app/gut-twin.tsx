import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';
import { BristolIcon } from '../src/components/Bristol';
import { ChartCard, LineChart } from '../src/components/charts';
import { PersonalBadge } from '../src/components/FoodChip';
import { Disclaimer, ErrorBlock, KV, Loading, Meter, Panel, Row, Screen, Section, T } from '../src/components/ui';
import { get } from '../src/lib/api';
import { STOOL_COLOURS, fmtDateTime, sentence, symptomLabel } from '../src/lib/format';
import { useTheme } from '../src/lib/theme';

const hourLabel = (h: number) => { const hh = Math.floor(h); const mm = Math.round((h - hh) * 60); return `${hh}:${String(mm).padStart(2, '0')}`; };

export default function GutTwin() {
  const { c } = useTheme();
  const q = useQuery({ queryKey: ['twin'], queryFn: () => get('/dashboard/digital-gut-twin') });
  const d: any = q.data;
  return (
    <Screen title="Digital Gut Twin" intro="A profile of your recorded habits and reactions over the last 60 days. It updates every time you add a record." onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <Loading /> : q.isError ? <ErrorBlock error={q.error} onRetry={() => q.refetch()} /> : d && (
        <>
          <Section title="What stands out" description="Each line names the records it came from." style={{ marginTop: 0 }}>
            {d.observations.length ? d.observations.map((o: any, i: number) => (
              <View key={i} style={{ borderLeftWidth: 2, borderColor: c.secondary, paddingLeft: 10, marginBottom: 10 }}>
                <T size={14}>{o.text}</T>
                <T tone="muted" size={12}>From: {o.source}</T>
              </View>
            )) : <T tone="muted" size={14}>Nothing yet. Observations appear once there are at least five records of a kind.</T>}
          </Section>

          <Section title="How foods have gone for you" description="Share of meals followed by a digestive symptom within 6 hours.">
            {!d.foodResponse.available ? <T tone="muted" size={14}>The analysis service is not reachable right now, so this section is empty. Everything else on this screen still works.</T>
              : d.foodResponse.foods.length === 0 ? <T tone="muted" size={14}>No food has been eaten at least twice yet.</T> : (
                <>
                  <Panel pad={0}>
                    {d.foodResponse.foods.map((f: any, i: number) => (
                      <Row key={f.key} style={{ justifyContent: 'space-between', padding: 12, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
                        <View style={{ flex: 1 }}><T size={14}>{f.label}</T><T tone="muted" size={12} mono>{f.reactions} of {f.exposures} meals</T></View>
                        <PersonalBadge badge={f.badge} />
                      </Row>
                    ))}
                  </Panel>
                  <T tone="muted" size={12} style={{ marginTop: 6 }}>{d.foodResponse.dataSufficiency.note}</T>
                </>
              )}
          </Section>

          {d.gutScoreHistory.length > 1 && (
            <Section title="Gut score history">
              <ChartCard title="Daily gut score" summary="Daily gut score snapshots"><LineChart data={d.gutScoreHistory} series={[{ key: 'score', label: 'Gut score' }]} /></ChartCard>
            </Section>
          )}

          <Section title="Recent changes" description="Last 14 days compared with the 14 days before.">
            <Panel pad={12}>
              <KV label="Measure" value={<T tone="muted" size={13}>Before / Recent</T>} />
              {d.recentChanges.map((r: any, i: number) => <KV key={r.metric} label={r.metric} value={`${r.previous ?? '-'}  /  ${r.recent ?? '-'}`} last={i === d.recentChanges.length - 1} />)}
            </Panel>
          </Section>

          <Section title="Data completeness" description="Share of the last 30 days with each kind of record.">
            <T size={26} weight="700" mono>{Math.round(d.dataCompleteness.overall * 100)}%</T>
            <View style={{ gap: 8, marginTop: 8 }}>
              {Object.entries(d.dataCompleteness.byType).map(([k, v]: any) => (
                <Row key={k}><T size={13} style={{ width: 80 }}>{sentence(k)}</T><Meter value={v} max={1} label={`${k} ${Math.round(v * 100)}%`} /><T tone="muted" size={12} mono style={{ width: 40, textAlign: 'right' }}>{Math.round(v * 100)}%</T></Row>
              ))}
            </View>
          </Section>

          <Section title="Most eaten">
            {d.frequentFoods.length ? <Panel pad={12}>{d.frequentFoods.map((f: any, i: number) => <KV key={f.name} label={f.name} value={f.count} last={i === d.frequentFoods.length - 1} />)}</Panel> : <T tone="muted" size={14}>No meals yet.</T>}
          </Section>
          <Section title="Symptoms">
            {d.symptomPattern.length ? <Panel pad={12}>{d.symptomPattern.map((s: any, i: number) => <KV key={s.type} label={symptomLabel(s.type)} value={`${s.count} times, avg ${s.averageSeverity}`} last={i === d.symptomPattern.length - 1} />)}</Panel> : <T tone="muted" size={14}>No symptoms recorded.</T>}
          </Section>
          <Section title="Meal timing">
            <Panel pad={12}>{d.mealTiming.byCategory.map((m: any, i: number) => <KV key={m.category} label={sentence(m.category)} value={`around ${hourLabel(m.averageHour)}`} last={i === d.mealTiming.byCategory.length - 1} />)}</Panel>
            {d.mealTiming.lateDinnerShare != null && <T size={14} style={{ marginTop: 8 }}>{Math.round(d.mealTiming.lateDinnerShare * 100)}% of dinners at 9 pm or later.</T>}
          </Section>
          <Section title="Sleep and stress">
            <T size={14}>Average sleep {d.sleep.averageHours ?? '-'} h over {d.sleep.records} nights. Average stress {d.stress.average ?? '-'} out of 10.</T>
          </Section>
          <Section title="Stool pattern">
            {d.stool.records ? (
              <>
                {Object.entries(d.stool.bristol).map(([k, v]: any) => <Row key={k} style={{ marginBottom: 4 }}><BristolIcon type={Number(k)} width={32} /><T size={14} style={{ flex: 1 }}>Type {k}</T><T tone="muted" size={13} mono>{v}</T></Row>)}
                {Object.keys(d.stool.colours).length > 0 && <T tone="muted" size={12} style={{ marginTop: 6 }}>Colours: {Object.entries(d.stool.colours).map(([k, v]) => `${STOOL_COLOURS.find((x) => x.value === k)?.label ?? k} ${v}`).join(', ')}</T>}
              </>
            ) : <T tone="muted" size={14}>No stool records.</T>}
          </Section>
          <T tone="muted" size={13} style={{ marginTop: 24 }}>{d.howItWorks} Generated {fmtDateTime(d.generatedAt)}.</T>
          <Disclaimer />
        </>
      )}
    </Screen>
  );
}
