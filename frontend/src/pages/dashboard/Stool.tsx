import { useQuery } from '@tanstack/react-query';
import { BarsChart, ChartFrame, useChartColors } from '../../components/charts/Charts';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { BristolIcon, StoolForm } from '../../features/forms';
import { RecordTable } from '../../features/tracker';
import { get } from '../../services/api';
import { BRISTOL, STOOL_COLOURS, fmtDateTime } from '../../utils/format';

export default function Stool() {
  const c = useChartColors();
  const analytics = useQuery({ queryKey: ['analytics', 30], queryFn: () => get('/dashboard/analytics', { days: 30 }) });
  const dist = BRISTOL.map((b) => ({ type: `Type ${b.type}`, n: b.type, count: Number(analytics.data?.bristolTypes?.[b.type] ?? 0) }));
  const total = dist.reduce((s, d) => s + d.count, 0);
  return (
    <>
      <PageHeader title="Stool" description="The Bristol stool chart sorts stool into seven types by shape. A pattern over weeks says more than any single day." />
      {total > 0 && (
        <div className="mb-6 grid gap-4 md:grid-cols-[1.3fr_1fr]">
          <ChartFrame title="Bristol types in the last 30 days" summary={dist.map((d) => `${d.type}: ${d.count}`).join(', ')} rows={dist} columns={[{ key: 'type', label: 'Type' }, { key: 'count', label: 'Records' }]}>
            <BarsChart data={dist} x="type" bars={[{ key: 'count', label: 'Records' }]} colorFor={(r) => (r.n >= 3 && r.n <= 5 ? c.secondary : c.warn)} />
          </ChartFrame>
          <div className="panel p-4 text-sm">
            <p className="font-medium">Reading the chart</p>
            <p className="mt-2 text-muted">Types 3 to 5 are the usual range (teal). Types 1 and 2 lean toward constipation, and 6 and 7 toward diarrhoea (orange).</p>
            <p className="num mt-3">{Math.round((dist.filter((d) => d.n >= 3 && d.n <= 5).reduce((s, d) => s + d.count, 0) / total) * 100)}% of your {total} records were types 3 to 5.</p>
            <p className="mt-3 text-xs text-muted">GutGenome does not diagnose from stool type. Ongoing changes, blood, or black tarry stool are reasons to see a doctor.</p>
          </div>
        </div>
      )}
      <RecordTable<any>
        endpoint="/stool"
        queryKey="stool"
        label="stool records"
        addLabel="Log a bowel movement"
        emptyText="Logging stool type helps show whether diet or stress changes affect digestion."
        renderForm={(p) => <StoolForm {...p} />}
        columns={[
          { label: 'When', className: 'whitespace-nowrap text-muted', render: (s) => fmtDateTime(s.recordedAt) },
          { label: 'Type', render: (s) => <span className="flex items-center gap-2"><BristolIcon type={s.bristolType} className="h-5 w-10" /> Type {s.bristolType}</span> },
          { label: 'Description', className: 'text-muted', render: (s) => BRISTOL.find((b) => b.type === s.bristolType)?.label },
          { label: 'Colour', render: (s) => { const col = STOOL_COLOURS.find((x) => x.value === s.colour); return col ? <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full" style={{ background: col.swatch }} />{col.label}</span> : '-'; } },
          { label: 'Times', className: 'num', render: (s) => s.frequency },
        ]}
      />
      <Section title="The seven types" className="mt-8">
        <dl className="divide-y divide-line rounded-md border border-line bg-surface">
          {BRISTOL.map((b) => (
            <div key={b.type} className="grid items-center gap-3 px-4 py-2.5 text-sm sm:grid-cols-[5rem_4rem_1fr_1.4fr]">
              <dt className="num font-medium">Type {b.type}</dt>
              <BristolIcon type={b.type} className="h-6 w-12" />
              <dd>{b.label}</dd>
              <dd className="text-muted">{b.note}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-xs text-muted">Scale from Lewis and Heaton, Scandinavian Journal of Gastroenterology, 1997.</p>
      </Section>
    </>
  );
}
