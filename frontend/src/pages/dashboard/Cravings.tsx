import { useQuery } from '@tanstack/react-query';
import { BarsChart, ChartFrame } from '../../components/charts/Charts';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { CravingForm } from '../../features/forms';
import { RecordTable } from '../../features/tracker';
import { get } from '../../services/api';
import { fmtDateTime, sentence } from '../../utils/format';

export default function Cravings() {
  const summary = useQuery({ queryKey: ['cravings-summary'], queryFn: () => get('/cravings-summary', { days: 30 }) });
  const s = summary.data;
  const byType = Object.entries(s?.byType ?? {}).map(([k, v]) => ({ type: sentence(k), count: v as number }));
  const byHour = (s?.byHour ?? []).map((n: number, h: number) => ({ hour: `${h}:00`, count: n }));
  return (
    <>
      <PageHeader title="Cravings" description="Note cravings when they hit. Over time you will see when they come and what sets them off." />
      {s && s.total > 0 && (
        <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_1.3fr]">
          <div className="panel space-y-3 p-4 text-sm">
            <p><span className="num text-2xl font-semibold">{s.total}</span> <span className="text-muted">cravings in the last 30 days</span></p>
            {s.gaveInRate != null && <p>You had the food {Math.round(s.gaveInRate * 100)}% of the time.</p>}
            {Object.keys(s.byTrigger).length > 0 && <p>Most common trigger: <span className="font-medium">{sentence(Object.entries(s.byTrigger).sort((a: any, b: any) => b[1] - a[1])[0][0])}</span></p>}
            {s.stressComparison.available ? (
              <p>On high-stress days you logged {s.stressComparison.perHighStressDay} cravings a day, against {s.stressComparison.perOtherDay} on other days.</p>
            ) : <p className="text-muted">{s.stressComparison.note}</p>}
            <p className="text-xs text-muted">{s.note}</p>
          </div>
          <ChartFrame title="By type" summary={byType.map((b) => `${b.type}: ${b.count}`).join(', ')} height={180} rows={byType} columns={[{ key: 'type', label: 'Type' }, { key: 'count', label: 'Times' }]}>
            <BarsChart data={byType} x="type" bars={[{ key: 'count', label: 'Times' }]} />
          </ChartFrame>
          <div className="lg:col-span-2">
            <ChartFrame title="Time of day" summary="Cravings by hour of day" height={160} rows={byHour} columns={[{ key: 'hour', label: 'Hour' }, { key: 'count', label: 'Cravings' }]}>
              <BarsChart data={byHour} x="hour" bars={[{ key: 'count', label: 'Cravings' }]} />
            </ChartFrame>
          </div>
        </div>
      )}
      <Section title="Log">
        <RecordTable<any>
          endpoint="/cravings" queryKey="cravings" label="cravings" addLabel="Log a craving" emptyPicture="jalebi"
          emptyText="Log a craving the next time one hits."
          renderForm={(p) => <CravingForm {...p} />}
          columns={[
            { label: 'When', className: 'text-muted', render: (c) => fmtDateTime(c.recordedAt) },
            { label: 'Craving', render: (c) => sentence(c.craving) },
            { label: 'Strength', className: 'num', render: (c) => `${c.intensity}/5` },
            { label: 'Trigger', className: 'text-muted', render: (c) => (c.trigger ? sentence(c.trigger) : '-') },
            { label: 'Had it', render: (c) => (c.gaveIn ? 'Yes' : 'No') },
          ]}
        />
      </Section>
    </>
  );
}
