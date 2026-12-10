import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChartFrame, TrendChart } from '../../components/charts/Charts';
import { PageHeader } from '../../components/common/PageHeader';
import { Tabs } from '../../components/common/Tabs';
import { MoodForm, SleepForm } from '../../features/forms';
import { RecordTable } from '../../features/tracker';
import { get } from '../../services/api';
import { fmtDate, fmtDateTime } from '../../utils/format';

const MOOD = ['', 'Very low', 'Low', 'Okay', 'Good', 'Very good'];

export default function SleepMood() {
  const [tab, setTab] = useState<'sleep' | 'mood'>('sleep');
  const analytics = useQuery({ queryKey: ['analytics', 30], queryFn: () => get('/dashboard/analytics', { days: 30 }) });
  return (
    <>
      <PageHeader title="Sleep and mood" description="Sleep, mood and stress often move with digestion. The gut-brain page checks whether they do in your records." />
      {analytics.data && (
        <div className="mb-6">
          <ChartFrame title="Sleep and stress, last 30 days" summary="Hours of sleep and stress rating per day" rows={analytics.data.series} columns={[{ key: 'day', label: 'Day' }, { key: 'sleepHours', label: 'Sleep (h)' }, { key: 'stress', label: 'Stress' }]}>
            <TrendChart data={analytics.data.series} series={[{ key: 'sleepHours', label: 'Sleep (hours)' }, { key: 'stress', label: 'Stress (1-10)', axis: 'right' }]} refLine={{ y: 7, label: '7 h' }} />
          </ChartFrame>
        </div>
      )}
      <Tabs label="Record type" value={tab} onChange={setTab} tabs={[{ value: 'sleep', label: 'Sleep' }, { value: 'mood', label: 'Mood and stress' }]} />
      {tab === 'sleep' ? (
        <RecordTable<any>
          endpoint="/wellness/sleep" queryKey="sleep" label="sleep records" addLabel="Log sleep" emptyPicture="turmeric-milk"
          emptyText="Log last night's sleep each morning. It takes a few seconds."
          renderForm={(p) => <SleepForm {...p} />}
          columns={[
            { label: 'Morning of', render: (s) => fmtDate(s.recordedAt) },
            { label: 'Hours', className: 'num', render: (s) => <span className={s.sleepDuration < 6 ? 'text-warn' : ''}>{s.sleepDuration} h</span> },
            { label: 'Quality', className: 'num', render: (s) => `${s.sleepQuality}/5` },
          ]}
        />
      ) : (
        <RecordTable<any>
          endpoint="/wellness/mood" queryKey="mood" label="mood records" addLabel="Log mood" emptyPicture="masala-chai"
          emptyText="A quick mood and stress rating once a day is enough."
          renderForm={(p) => <MoodForm {...p} />}
          columns={[
            { label: 'When', className: 'text-muted', render: (m) => fmtDateTime(m.recordedAt) },
            { label: 'Mood', render: (m) => MOOD[m.mood] },
            { label: 'Stress', className: 'num', render: (m) => <span className={m.stressLevel >= 7 ? 'font-medium text-warn' : ''}>{m.stressLevel}/10</span> },
            { label: 'Notes', className: 'text-muted', render: (m) => m.notes ?? '' },
          ]}
        />
      )}
    </>
  );
}
