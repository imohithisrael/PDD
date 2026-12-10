import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, Eye, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Drawer } from '../../components/common/Drawer';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { EmptyState, ErrorBlock, LoadingBlock, QueryState } from '../../components/common/States';
import { Field, Segmented } from '../../components/forms/Field';
import { useToast } from '../../context/ToastContext';
import { useRefreshAfterChange } from '../../hooks/useData';
import { del, downloadFile, errorMessage, get, post } from '../../services/api';
import { fmtDateLong, fmtDateTime, symptomLabel } from '../../utils/format';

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

export const downloadReport = (id: string) => downloadFile(`/reports/${id}/download`, 'gutgenome-report');

function Preview({ id }: { id: string }) {
  const q = useQuery({ queryKey: ['report-preview', id], queryFn: () => get(`/reports/${id}/preview`) });
  return (
    <QueryState query={q}>
      {(d: any) => (
        <div className="space-y-5 text-sm">
          <p className="text-muted">{typeLabel(d.report.reportType)}, {fmtDateLong(d.report.dateRange.from)} to {fmtDateLong(d.report.dateRange.to)}</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
            {[['Days with records', d.summary.daysWithRecords], ['Meals', d.summary.meals], ['Symptoms', d.summary.symptoms], ['Average sleep (h)', d.summary.averageSleep], ['Average stress', d.summary.averageStress], ['Average water (ml)', d.summary.averageWaterOnLoggedDays], ['Average meal score', d.summary.averageMealScore], ['Latest gut score', d.summary.latestGutScore]].map(([k, v]) => (
              <div key={k as string}><dt className="text-xs text-muted">{k}</dt><dd className="num font-medium">{v ?? '-'}</dd></div>
            ))}
          </dl>
          {d.symptomFreq.length > 0 && <div><p className="font-medium">Symptoms</p><ul className="mt-1 text-muted">{d.symptomFreq.map((s: any) => <li key={s.type}>{symptomLabel(s.type)}: {s.count} times, average {s.averageSeverity}</li>)}</ul></div>}
          {d.topFoods.length > 0 && <div><p className="font-medium">Most eaten</p><p className="mt-1 text-muted">{d.topFoods.map((f: any) => `${f.name} (${f.count})`).join(', ')}</p></div>}
          <p className="text-xs text-muted">The downloaded file is rebuilt from your records at the moment you download it.</p>
        </div>
      )}
    </QueryState>
  );
}

export default function Reports() {
  const [type, setType] = useState('weekly');
  const [format, setFormat] = useState<'pdf' | 'csv'>('pdf');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const list = useQuery({ queryKey: ['reports'], queryFn: () => get<any[]>('/reports') });

  const generate = useMutation({
    mutationFn: () => post('/reports/generate', { reportType: type, format, ...(from && { from: new Date(from).toISOString() }), ...(to && { to: new Date(`${to}T23:59:59`).toISOString() }) }),
    onSuccess: async (r: any) => {
      notify('Report generated. Downloading now.');
      refresh();
      await download(r.data._id);
    },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  const remove = useMutation({ mutationFn: (id: string) => del(`/reports/${id}`), onSuccess: () => { notify('Report deleted'); setDeleting(null); refresh(); }, onError: (e) => notify(errorMessage(e), 'error') });
  async function download(id: string) {
    setDownloading(id);
    try {
      await downloadReport(id);
    } catch (e) {
      notify(errorMessage(e, 'The download failed. Try again.'), 'error');
    } finally {
      setDownloading(null);
    }
  }

  return (
    <>
      <PageHeader title="Reports" description="PDF reports to read or share, and CSV files to open in Excel. Every file is built from your saved records." />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,24rem)_1fr]">
        <form className="panel h-fit space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); generate.mutate(); }}>
          <h2 className="section-title">New report</h2>
          <Field label="Report" htmlFor="r-type"><select id="r-type" className="input" value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></Field>
          <Field label="Format"><Segmented label="Format" value={format} onChange={setFormat} options={[{ value: 'pdf', label: 'PDF' }, { value: 'csv', label: 'CSV' }]} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="From" htmlFor="r-from"><input id="r-from" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="To" htmlFor="r-to"><input id="r-to" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
          <p className="hint">Leave dates empty for the usual period (1 day, 7 days or 30 days).</p>
          <button className="btn-primary w-full" disabled={generate.isPending}>{generate.isPending ? 'Generating' : 'Generate and download'}</button>
        </form>

        <Section title="Your reports">
          {list.isLoading ? <LoadingBlock /> : list.isError ? <ErrorBlock error={list.error} onRetry={() => list.refetch()} /> : !list.data?.length ? <EmptyState title="No reports yet">Generate one on the left. It will stay here so you can download it again.</EmptyState> : (
            <ul className="divide-y divide-line rounded-md border border-line bg-surface">
              {list.data.map((r) => (
                <li key={r._id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="rounded bg-sunken px-1.5 py-0.5 text-xs font-medium uppercase text-muted">{r.format}</span>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="font-medium">{typeLabel(r.reportType)}</span>
                    <span className="block text-xs text-muted">{fmtDateLong(r.dateRange.from)} to {fmtDateLong(r.dateRange.to)}. Made {fmtDateTime(r.generatedAt)}</span>
                  </span>
                  <button className="btn-ghost p-1.5" onClick={() => setPreview(r._id)} aria-label="Preview report"><Eye className="h-4 w-4" /></button>
                  <button className="btn-ghost p-1.5" onClick={() => download(r._id)} disabled={downloading === r._id} aria-label="Download report"><Download className="h-4 w-4" /></button>
                  <button className="btn-ghost p-1.5 text-danger" onClick={() => setDeleting(r._id)} aria-label="Delete report"><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
      <Drawer open={!!preview} onClose={() => setPreview(null)} title="Report preview">{preview && <Preview id={preview} />}</Drawer>
      <ConfirmDialog open={!!deleting} title="Delete this report?" onCancel={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting)} busy={remove.isPending}>Your records stay. You can generate the report again any time.</ConfirmDialog>
    </>
  );
}
