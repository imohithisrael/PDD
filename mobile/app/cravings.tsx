import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';
import { BarChart, ChartCard, HBars } from '../src/components/charts';
import { Panel, Screen, Section, T } from '../src/components/ui';
import { CravingForm } from '../src/features/forms';
import { RecordList } from '../src/features/RecordList';
import { get } from '../src/lib/api';
import { fmtDateTime, sentence } from '../src/lib/format';

export default function Cravings() {
  const summary = useQuery({ queryKey: ['cravings-summary'], queryFn: () => get('/cravings-summary', { days: 30 }) });
  const s: any = summary.data;
  const byType = Object.entries(s?.byType ?? {}).map(([k, v]) => ({ label: sentence(k), value: v as number }));
  const byHour = (s?.byHour ?? []).map((n: number, h: number) => ({ hour: `${h}`, count: n }));
  return (
    <Screen title="Cravings" intro="Note cravings when they hit. Over time you will see when they come and what sets them off.">
      {s && s.total > 0 && (
        <>
          <Panel style={{ marginBottom: 14 }}>
            <T size={14}><T size={26} weight="700" mono>{s.total}</T>  <T tone="muted" size={14}>cravings in the last 30 days</T></T>
            <View style={{ gap: 6, marginTop: 8 }}>
              {s.gaveInRate != null && <T size={14}>You had the food {Math.round(s.gaveInRate * 100)}% of the time.</T>}
              {Object.keys(s.byTrigger).length > 0 && <T size={14}>Most common trigger: <T size={14} weight="600">{sentence((Object.entries(s.byTrigger) as [string, number][]).sort((a, b) => b[1] - a[1])[0][0])}</T></T>}
              {s.stressComparison.available
                ? <T size={14}>On high-stress days you logged {s.stressComparison.perHighStressDay} cravings a day, against {s.stressComparison.perOtherDay} on other days.</T>
                : <T tone="muted" size={14}>{s.stressComparison.note}</T>}
              <T tone="muted" size={12}>{s.note}</T>
            </View>
          </Panel>
          <ChartCard title="By type" summary={byType.map((b) => `${b.label}: ${b.value}`).join(', ')}><HBars rows={byType} /></ChartCard>
          <ChartCard title="Time of day" summary="Cravings by hour of day"><BarChart data={byHour} x="hour" y="count" height={150} xFormat={(v) => `${v}h`} /></ChartCard>
        </>
      )}
      <Section title="Log">
        <RecordList<any>
          endpoint="/cravings" queryKey="cravings" label="cravings" addLabel="Log a craving" emptyPicture="jalebi"
          emptyText="Log a craving the next time one hits."
          renderForm={(p) => <CravingForm {...p} />}
          renderRow={(x) => (
            <View style={{ gap: 2 }}>
              <T size={14} weight="500">{sentence(x.craving)} <T tone="muted" size={13} mono>{x.intensity}/5</T></T>
              <T tone="muted" size={12}>{fmtDateTime(x.recordedAt)}{x.trigger ? `, ${sentence(x.trigger)}` : ''}, {x.gaveIn ? 'had it' : 'did not have it'}</T>
            </View>
          )}
        />
      </Section>
    </Screen>
  );
}
