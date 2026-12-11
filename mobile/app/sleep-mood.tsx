import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { ChartCard, LineChart, lineLegend } from '../src/components/charts';
import { Screen, T, Tabs } from '../src/components/ui';
import { MoodForm, SleepForm } from '../src/features/forms';
import { RecordList } from '../src/features/RecordList';
import { get } from '../src/lib/api';
import { fmtDate, fmtDateTime } from '../src/lib/format';
import { useTheme } from '../src/lib/theme';

const MOOD = ['', 'Very low', 'Low', 'Okay', 'Good', 'Very good'];

export default function SleepMood() {
  const { c } = useTheme();
  const [tab, setTab] = useState<'sleep' | 'mood'>('sleep');
  const analytics = useQuery({ queryKey: ['analytics', 30], queryFn: () => get('/dashboard/analytics', { days: 30 }) });
  const a: any = analytics.data;
  const series = [{ key: 'sleepHours', label: 'Sleep (hours)' }, { key: 'stress', label: 'Stress (1-10)', axis: 'right' as const }];
  return (
    <Screen title="Sleep and mood" intro="Sleep, mood and stress often move with digestion. The gut-brain screen checks whether they do in your records.">
      {a && (
        <ChartCard title="Sleep and stress, last 30 days" summary="Hours of sleep and stress rating per day" legend={lineLegend(series, c)}>
          <LineChart data={a.series} series={series} refLine={{ y: 7, label: '7 h' }} />
        </ChartCard>
      )}
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'sleep', label: 'Sleep' }, { value: 'mood', label: 'Mood and stress' }]} />
      {tab === 'sleep' ? (
        <RecordList<any>
          endpoint="/wellness/sleep" queryKey="sleep" label="sleep records" addLabel="Log sleep" emptyPicture="turmeric-milk"
          emptyText="Log last night's sleep each morning. It takes a few seconds."
          renderForm={(p) => <SleepForm {...p} />}
          renderRow={(s) => (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingRight: 8 }}>
              <T size={14}>Morning of {fmtDate(s.recordedAt)}</T>
              <T size={14} mono tone={s.sleepDuration < 6 ? 'warn' : 'ink'}>{s.sleepDuration} h, quality {s.sleepQuality}/5</T>
            </View>
          )}
        />
      ) : (
        <RecordList<any>
          endpoint="/wellness/mood" queryKey="mood" label="mood records" addLabel="Log mood" emptyPicture="masala-chai"
          emptyText="A quick mood and stress rating once a day is enough."
          renderForm={(p) => <MoodForm {...p} />}
          renderRow={(m) => (
            <View style={{ gap: 2 }}>
              <T size={14}>{MOOD[m.mood]} mood, stress <T size={14} mono tone={m.stressLevel >= 7 ? 'warn' : 'ink'}>{m.stressLevel}/10</T></T>
              <T tone="muted" size={12}>{fmtDateTime(m.recordedAt)}</T>
              {m.notes ? <T tone="muted" size={13}>{m.notes}</T> : null}
            </View>
          )}
        />
      )}
    </Screen>
  );
}
