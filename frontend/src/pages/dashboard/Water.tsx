import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, Droplets } from 'lucide-react';
import { BarsChart, ChartFrame, Meter } from '../../components/charts/Charts';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { QueryState } from '../../components/common/States';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { WaterForm } from '../../features/forms';
import { RecordTable } from '../../features/tracker';
import { useRefreshAfterChange } from '../../hooks/useData';
import { errorMessage, get, post } from '../../services/api';
import { fmtDateTime } from '../../utils/format';

export function QuickWater() {
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const add = useMutation({
    mutationFn: (ml: number) => post('/hydration', { quantity: ml, unit: 'ml', recordedAt: new Date().toISOString() }),
    onSuccess: (_r, ml) => {
      notify(`${ml} ml added`);
      refresh();
    },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  return (
    <div className="flex flex-wrap gap-2">
      {[150, 250, 500].map((ml) => (
        <button key={ml} className="btn-quiet" disabled={add.isPending} onClick={() => add.mutate(ml)}><Droplets className="h-4 w-4 text-secondary" /> {ml} ml</button>
      ))}
    </div>
  );
}

export default function Water() {
  const { preferences } = useAuth();
  const schedule = useQuery({ queryKey: ['water-schedule'], queryFn: () => get('/water-schedule') });
  const analytics = useQuery({ queryKey: ['analytics', 14], queryFn: () => get('/dashboard/analytics', { days: 14 }) });
  const units = preferences?.units ?? 'ml';
  const show = (ml: number) => (units === 'l' ? `${(ml / 1000).toFixed(2)} L` : `${ml} ml`);
  return (
    <>
      <PageHeader title="Water" description="Track water against your own goal. Needs vary with weather, activity and health, so the goal is yours to set in settings." />
      <QueryState query={schedule}>
        {(s: any) => (
          <div className="mb-8 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
            <div className="panel p-5">
              <p className="text-sm text-muted">Today</p>
              <p className="num mt-1 text-3xl font-semibold">{show(s.todayMl)} <span className="text-base font-normal text-muted">of {show(s.goalMl)}</span></p>
              <div className="mt-3"><Meter value={s.todayMl} max={s.goalMl} label="Water today against goal" tone={s.todayMl >= s.goalMl ? 'good' : 'secondary'} /></div>
              <div className="mt-4"><QuickWater /></div>
              {s.suggestedGoalMl && s.suggestedGoalMl !== s.goalMl && <p className="mt-4 text-xs text-muted">From your weight and activity, a starting goal of about {show(s.suggestedGoalMl)} would fit. {s.note}</p>}
            </div>
            <div>
              <h2 className="section-title mb-2">Today's schedule</h2>
              <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {s.schedule.map((slot: any) => (
                  <li key={slot.time} className={`flex items-center justify-between rounded border px-3 py-2 text-sm ${slot.done ? 'border-good/40 bg-good/10' : slot.due ? 'border-warn/50 bg-warn/10' : 'border-line bg-surface'}`}>
                    <span className="num">{slot.time}</span>
                    {slot.done ? <Check className="h-4 w-4 text-good" aria-label="Done" /> : <span className="num text-xs text-muted">{slot.ml} ml</span>}
                  </li>
                ))}
              </ol>
              <ul className="mt-4 space-y-1 text-sm text-muted">{s.tips.map((t: string) => <li key={t}>{t}</li>)}</ul>
            </div>
          </div>
        )}
      </QueryState>
      {analytics.data && (
        <Section title="Last 14 days">
          <ChartFrame title="Water per day" summary={`Daily water over 14 days against a goal of ${analytics.data.hydrationGoalMl} ml`} rows={analytics.data.series} columns={[{ key: 'day', label: 'Day' }, { key: 'waterMl', label: 'Water (ml)' }]}>
            <BarsChart data={analytics.data.series} x="day" bars={[{ key: 'waterMl', label: 'Water (ml)' }]} refLine={{ y: analytics.data.hydrationGoalMl, label: 'Goal' }} />
          </ChartFrame>
        </Section>
      )}
      <Section title="History">
        <RecordTable<any>
          endpoint="/hydration"
          queryKey="hydration"
          label="water entries"
          emptyPicture="soda-water"
        addLabel="Add water"
          emptyText="Add a glass to get started."
          renderForm={(p) => <WaterForm {...p} units={units} />}
          columns={[
            { label: 'When', className: 'text-muted', render: (w) => fmtDateTime(w.recordedAt) },
            { label: 'Amount', className: 'num', render: (w) => show(w.quantityMl) },
          ]}
        />
      </Section>
    </>
  );
}
