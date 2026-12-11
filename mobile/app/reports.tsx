import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { DateField } from '../src/components/DateField';
import { Btn, Confirm, EmptyState, ErrorBlock, Field, IconBtn, KV, Loading, Panel, QueryState, Row, Screen, Section, Segmented, Select, Sheet, SheetBody, SwitchRow, T } from '../src/components/ui';
import { del, downloadAndShare, errorMessage, get, post } from '../src/lib/api';
import { useRefreshAfterChange } from '../src/lib/data';
import { dayKey, fmtDateLong, fmtDateTime, symptomLabel } from '../src/lib/format';
import { useTheme } from '../src/lib/theme';
import { useToast } from '../src/lib/toast';

const TYPES = [
  { value: 'daily', label: 'Daily wellness report' },
  { value: 'weekly', label: 'Weekly wellness report' },
  { value: 'monthly', label: 'Monthly wellness report' },
  { value: 'meal-history', label: 'Meal history' },
  { value: 'symptom-history', label: 'Symptom history' },
  { value: 'hydration-sleep', label: 'Water and sleep' },
  { value: 'gut-score', label: 'Gut score' },
  { value: 'personalised-patterns', label: 'Personal digestive patterns' },
  { value: 'doctor-summary', label: 'Summary for a doctor' },
];
const typeLabel = (v: string) => TYPES.find((t) => t.value === v)?.label ?? v;

function Preview({ id }: { id: string }) {
  const q = useQuery({ queryKey: ['report-preview', id], queryFn: () => get(`/reports/${id}/preview`) });
  return (
    <QueryState query={q}>
      {(d: any) => (
        <View style={{ gap: 14 }}>
          <T tone="muted" size={14}>{typeLabel(d.report.reportType)}, {fmtDateLong(d.report.dateRange.from)} to {fmtDateLong(d.report.dateRange.to)}</T>
          <Panel pad={12}>
            {([['Days with records', d.summary.daysWithRecords], ['Meals', d.summary.meals], ['Symptoms', d.summary.symptoms], ['Average sleep (h)', d.summary.averageSleep], ['Average stress', d.summary.averageStress], ['Average water (ml)', d.summary.averageWaterOnLoggedDays], ['Average meal score', d.summary.averageMealScore], ['Latest gut score', d.summary.latestGutScore]] as [string, any][]).map(([k, v], i, all) => (
              <KV key={k} label={k} value={v ?? '-'} last={i === all.length - 1} />
            ))}
          </Panel>
          {d.symptomFreq.length > 0 && <View><T size={14} weight="600">Symptoms</T>{d.symptomFreq.map((s: any) => <T key={s.type} tone="muted" size={13}>{symptomLabel(s.type)}: {s.count} times, average {s.averageSeverity}</T>)}</View>}
          {d.topFoods.length > 0 && <View><T size={14} weight="600">Most eaten</T><T tone="muted" size={13}>{d.topFoods.map((f: any) => `${f.name} (${f.count})`).join(', ')}</T></View>}
          <T tone="muted" size={12}>The downloaded file is rebuilt from your records at the moment you download it.</T>
        </View>
      )}
    </QueryState>
  );
}

export default function Reports() {
  const { c } = useTheme();
  const [type, setType] = useState('weekly');
  const [format, setFormat] = useState<'pdf' | 'csv'>('pdf');
  const [custom, setCustom] = useState(false);
  const [from, setFrom] = useState(() => new Date(Date.now() - 6 * 86400000));
  const [to, setTo] = useState(() => new Date());
  const [preview, setPreview] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const list = useQuery({ queryKey: ['reports'], queryFn: () => get<any[]>('/reports') });

  async function download(id: string) {
    setDownloading(id);
    try {
      await downloadAndShare(`/reports/${id}/download`, 'gutgenome-report');
    } catch (e) {
      notify(errorMessage(e, 'The download failed. Try again.'), 'error');
    } finally {
      setDownloading(null);
    }
  }
  const generate = useMutation({
    mutationFn: () => post('/reports/generate', {
      reportType: type, format,
      ...(custom && { from: new Date(`${dayKey(from)}T00:00:00`).toISOString(), to: new Date(`${dayKey(to)}T23:59:59`).toISOString() }),
    }),
    onSuccess: async (r: any) => { notify('Report generated. Opening it now.'); refresh(); await download(r.data._id); },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  const remove = useMutation({ mutationFn: (id: string) => del(`/reports/${id}`), onSuccess: () => { notify('Report deleted'); setDeleting(null); refresh(); }, onError: (e) => notify(errorMessage(e), 'error') });

  return (
    <Screen title="Reports" intro="PDF reports to read or share, and CSV files to open in Excel. Every file is built from your saved records." onRefresh={() => list.refetch()} refreshing={list.isRefetching}>
      <Panel>
        <T size={16} weight="600" style={{ marginBottom: 12 }}>New report</T>
        <Field label="Report"><Select label="Report" value={type} onChange={setType} options={TYPES} /></Field>
        <Field label="Format"><Segmented label="Format" value={format} onChange={setFormat} options={[{ value: 'pdf', label: 'PDF' }, { value: 'csv', label: 'CSV' }]} /></Field>
        <SwitchRow label="Choose my own dates" hint="Otherwise the usual period is used (1 day, 7 days or 30 days)." value={custom} onChange={setCustom} />
        {custom && (
          <Row gap={10} style={{ marginTop: 8 }}>
            <Field label="From" style={{ flex: 1 }}><DateField label="From" mode="date" value={from} onChange={setFrom} maximumDate={new Date()} /></Field>
            <Field label="To" style={{ flex: 1 }}><DateField label="To" mode="date" value={to} onChange={setTo} maximumDate={new Date()} /></Field>
          </Row>
        )}
        <Btn label={generate.isPending ? 'Generating' : 'Generate and open'} busy={generate.isPending} onPress={() => generate.mutate()} style={{ marginTop: 8 }} />
      </Panel>

      <Section title="Your reports">
        {list.isLoading ? <Loading /> : list.isError ? <ErrorBlock error={list.error} onRetry={() => list.refetch()} /> : !list.data?.length ? <EmptyState title="No reports yet">Generate one above. It stays here so you can open it again.</EmptyState> : (
          <Panel pad={0}>
            {list.data.map((r, i) => (
              <Row key={r._id} gap={6} style={{ paddingLeft: 12, paddingRight: 4, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
                <View style={{ backgroundColor: c.sunken, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 }}><T tone="muted" size={11} weight="600">{r.format.toUpperCase()}</T></View>
                <View style={{ flex: 1 }}>
                  <T size={14} weight="500">{typeLabel(r.reportType)}</T>
                  <T tone="muted" size={12}>{fmtDateLong(r.dateRange.from)} to {fmtDateLong(r.dateRange.to)}. Made {fmtDateTime(r.generatedAt)}</T>
                </View>
                <IconBtn icon="eye-outline" label="Preview report" tone="muted" onPress={() => setPreview(r._id)} />
                <IconBtn icon={downloading === r._id ? 'hourglass-outline' : 'share-outline'} label="Open or share report" tone="muted" onPress={() => downloading ? undefined : download(r._id)} />
                <IconBtn icon="trash-outline" label="Delete report" tone="danger" onPress={() => setDeleting(r._id)} />
              </Row>
            ))}
          </Panel>
        )}
      </Section>
      <Sheet open={!!preview} onClose={() => setPreview(null)} title="Report preview"><SheetBody>{preview && <Preview id={preview} />}</SheetBody></Sheet>
      <Confirm open={!!deleting} title="Delete this report?" onCancel={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting)} busy={remove.isPending}>Your records stay. You can generate the report again any time.</Confirm>
    </Screen>
  );
}
