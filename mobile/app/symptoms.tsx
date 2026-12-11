import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { BarChart, ChartCard, HBars } from '../src/components/charts';
import { Screen, Select, T } from '../src/components/ui';
import { SymptomForm } from '../src/features/forms';
import { RecordList } from '../src/features/RecordList';
import { get } from '../src/lib/api';
import { SYMPTOMS, fmtDateTime, symptomLabel } from '../src/lib/format';

export default function Symptoms() {
  const [type, setType] = useState('');
  const analytics = useQuery({ queryKey: ['analytics', 30], queryFn: () => get('/dashboard/analytics', { days: 30 }) });
  const a: any = analytics.data;
  const freq = Object.entries(a?.symptomTypes ?? {}).map(([k, v]) => ({ label: symptomLabel(k), value: v as number })).sort((x, y) => y.value - x.value);
  return (
    <Screen title="Symptoms" intro="Log symptoms when they happen. Linking a symptom to the meal before it helps the trigger analysis.">
      {freq.length > 0 && (
        <>
          <ChartCard title="Symptoms in the last 30 days" summary={freq.map((f) => `${f.label}: ${f.value}`).join(', ')}><HBars rows={freq} /></ChartCard>
          <ChartCard title="Daily symptom severity" summary="Total severity per day over 30 days"><BarChart data={a.series} x="day" y="severity" /></ChartCard>
        </>
      )}
      <View style={{ marginBottom: 12 }}>
        <Select label="Filter by symptom" value={type} onChange={setType} options={[{ value: '', label: 'All symptoms' }, ...SYMPTOMS]} />
      </View>
      <RecordList<any>
        endpoint="/symptoms" queryKey="symptoms" params={{ symptomType: type || undefined }} label="symptoms" addLabel="Log a symptom"
        emptyText="Nothing logged. That is good news, or a reminder to log the next one."
        renderForm={(p) => <SymptomForm {...p} />}
        renderRow={(s) => (
          <View style={{ gap: 2 }}>
            <T size={15} weight="500">{symptomLabel(s.symptomType)} <T size={14} tone={s.severity >= 7 ? 'danger' : 'muted'} weight={s.severity >= 7 ? '600' : '400'} mono>{s.severity}/10</T></T>
            <T tone="muted" size={12}>{fmtDateTime(s.date)}{s.durationMinutes ? `, ${s.durationMinutes} min` : ''}{s.associatedMealId ? ', linked to a meal' : ''}</T>
            {s.notes ? <T tone="muted" size={13}>{s.notes}</T> : null}
          </View>
        )}
      />
    </Screen>
  );
}
