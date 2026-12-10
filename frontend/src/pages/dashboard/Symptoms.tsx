import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { BarsChart, ChartFrame } from '../../components/charts/Charts';
import { PageHeader } from '../../components/common/PageHeader';
import { SymptomForm } from '../../features/forms';
import { RecordTable } from '../../features/tracker';
import { get } from '../../services/api';
import { SYMPTOMS, fmtDateTime, symptomLabel } from '../../utils/format';

export default function Symptoms() {
  const [type, setType] = useState('');
  const analytics = useQuery({ queryKey: ['analytics', 30], queryFn: () => get('/dashboard/analytics', { days: 30 }) });
  const freq = Object.entries(analytics.data?.symptomTypes ?? {}).map(([k, v]) => ({ type: symptomLabel(k), count: v as number })).sort((a, b) => b.count - a.count);
  return (
    <>
      <PageHeader title="Symptoms" description="Log symptoms when they happen. Linking a symptom to the meal before it helps the trigger analysis." />
      {freq.length > 0 && (
        <div className="mb-6 grid gap-4 md:grid-cols-2">
          <ChartFrame title="Symptoms in the last 30 days" summary={freq.map((f) => `${f.type}: ${f.count}`).join(', ')} height={Math.max(140, freq.length * 34)} rows={freq} columns={[{ key: 'type', label: 'Symptom' }, { key: 'count', label: 'Times' }]}>
            <BarsChart data={freq} x="type" layout="vertical" bars={[{ key: 'count', label: 'Times' }]} />
          </ChartFrame>
          <ChartFrame title="Daily symptom severity" summary="Total severity per day over 30 days" rows={analytics.data?.series} columns={[{ key: 'day', label: 'Day' }, { key: 'severity', label: 'Total severity' }]}>
            <BarsChart data={analytics.data?.series ?? []} x="day" bars={[{ key: 'severity', label: 'Total severity' }]} />
          </ChartFrame>
        </div>
      )}
      <div className="mb-4 max-w-xs">
        <select className="input" value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by symptom">
          <option value="">All symptoms</option>
          {SYMPTOMS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>
      <RecordTable<any>
        endpoint="/symptoms"
        queryKey="symptoms"
        params={{ symptomType: type || undefined }}
        label="symptoms"
        addLabel="Log a symptom"
        emptyText="Nothing logged. That is good news, or a reminder to log the next one."
        renderForm={(p) => <SymptomForm {...p} />}
        columns={[
          { label: 'When', className: 'whitespace-nowrap text-muted', render: (s) => fmtDateTime(s.date) },
          { label: 'Symptom', render: (s) => <>{symptomLabel(s.symptomType)}{s.associatedMealId && <span className="ml-2 text-xs text-muted">linked to a meal</span>}</> },
          { label: 'Severity', className: 'num', render: (s) => <span className={s.severity >= 7 ? 'font-semibold text-danger' : ''}>{s.severity}/10</span> },
          { label: 'Duration', className: 'num text-muted', render: (s) => (s.durationMinutes ? `${s.durationMinutes} min` : '-') },
          { label: 'Notes', className: 'text-muted', render: (s) => s.notes ?? '' },
        ]}
      />
    </>
  );
}
