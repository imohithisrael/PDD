import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';
import { BristolIcon } from '../src/components/Bristol';
import { BarChart, ChartCard } from '../src/components/charts';
import { Panel, Row, Screen, Section, T } from '../src/components/ui';
import { StoolForm } from '../src/features/forms';
import { RecordList } from '../src/features/RecordList';
import { get } from '../src/lib/api';
import { BRISTOL, STOOL_COLOURS, fmtDateTime } from '../src/lib/format';
import { useTheme } from '../src/lib/theme';

export default function Stool() {
  const { c } = useTheme();
  const analytics = useQuery({ queryKey: ['analytics', 30], queryFn: () => get('/dashboard/analytics', { days: 30 }) });
  const a: any = analytics.data;
  const dist = BRISTOL.map((b) => ({ type: `T${b.type}`, n: b.type, count: Number(a?.bristolTypes?.[b.type] ?? 0) }));
  const total = dist.reduce((s, d) => s + d.count, 0);
  const usual = dist.filter((d) => d.n >= 3 && d.n <= 5).reduce((s, d) => s + d.count, 0);
  return (
    <Screen title="Stool" intro="The Bristol stool chart sorts stool into seven types by shape. A pattern over weeks says more than any single day.">
      {total > 0 && (
        <>
          <ChartCard title="Bristol types in the last 30 days" summary={dist.map((d) => `Type ${d.n}: ${d.count}`).join(', ')}>
            <BarChart data={dist} x="type" y="count" xFormat={(v) => String(v)} colorFor={(r) => (r.n >= 3 && r.n <= 5 ? c.secondary : c.warn)} />
          </ChartCard>
          <Panel style={{ marginBottom: 16 }}>
            <T size={14} weight="600">Reading the chart</T>
            <T tone="muted" size={13} style={{ marginTop: 4 }}>Types 3 to 5 are the usual range (teal). Types 1 and 2 lean toward constipation, and 6 and 7 toward diarrhoea (orange).</T>
            <T size={14} mono style={{ marginTop: 8 }}>{Math.round((usual / total) * 100)}% of your {total} records were types 3 to 5.</T>
            <T tone="muted" size={12} style={{ marginTop: 8 }}>GutGenome does not diagnose from stool type. Ongoing changes, blood, or black tarry stool are reasons to see a doctor.</T>
          </Panel>
        </>
      )}
      <RecordList<any>
        endpoint="/stool" queryKey="stool" label="stool records" addLabel="Log a bowel movement"
        emptyText="Logging stool type helps show whether diet or stress changes affect digestion."
        renderForm={(p) => <StoolForm {...p} />}
        renderRow={(s) => {
          const col = STOOL_COLOURS.find((x) => x.value === s.colour);
          return (
            <View style={{ gap: 4 }}>
              <Row gap={10}><BristolIcon type={s.bristolType} width={40} /><T size={15} weight="500">Type {s.bristolType}</T><T tone="muted" size={12}>x{s.frequency}</T></Row>
              <T tone="muted" size={13}>{BRISTOL.find((b) => b.type === s.bristolType)?.label}</T>
              <Row gap={8}>
                <T tone="muted" size={12}>{fmtDateTime(s.recordedAt)}</T>
                {col ? <Row gap={4}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: col.swatch }} /><T tone="muted" size={12}>{col.label}</T></Row> : null}
              </Row>
            </View>
          );
        }}
      />
      <Section title="The seven types">
        <Panel pad={0}>
          {BRISTOL.map((b, i) => (
            <View key={b.type} style={{ flexDirection: 'row', gap: 10, padding: 12, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
              <BristolIcon type={b.type} width={44} />
              <View style={{ flex: 1 }}>
                <T size={14} weight="500">Type {b.type}: {b.label}</T>
                <T tone="muted" size={13}>{b.note}</T>
              </View>
            </View>
          ))}
        </Panel>
        <T tone="muted" size={12} style={{ marginTop: 8 }}>Scale from Lewis and Heaton, Scandinavian Journal of Gastroenterology, 1997.</T>
      </Section>
    </Screen>
  );
}
