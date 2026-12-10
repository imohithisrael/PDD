import { useMutation } from '@tanstack/react-query';
import type { AxiosError } from 'axios';
import { Download, FileUp } from 'lucide-react';
import { useRef, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { useRefreshAfterChange } from '../hooks/useData';
import { api, downloadFile, errorMessage } from '../services/api';

const KINDS = [
  { kind: 'water', label: 'Water', columns: 'date, amount_ml' },
  { kind: 'sleep', label: 'Sleep', columns: 'date, hours, quality (1-5)' },
  { kind: 'mood', label: 'Mood and stress', columns: 'date, mood (1-5), stress (1-10)' },
  { kind: 'symptoms', label: 'Symptoms', columns: 'date, symptom, severity (1-10)' },
];

// CSV import of older records, and a full JSON export of everything stored.
export function DataTransfer() {
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const [kind, setKind] = useState('water');
  const [file, setFile] = useState<File | null>(null);
  const [rowErrors, setRowErrors] = useState<{ line: number; message: string }[]>([]);
  const [exporting, setExporting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const spec = KINDS.find((k) => k.kind === kind)!;

  const importFile = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      form.append('file', file!);
      const r = await api.post(`/data/import/${kind}`, form);
      return r.data as { message: string };
    },
    onSuccess: (r) => {
      notify(r.message);
      setFile(null);
      setRowErrors([]);
      if (input.current) input.current.value = '';
      refresh();
    },
    onError: (e) => {
      const details = (e as AxiosError<any>)?.response?.data?.error?.details;
      setRowErrors(Array.isArray(details) ? details : []);
      notify(errorMessage(e, 'The import failed'), 'error');
    },
  });

  const exportAll = async () => {
    setExporting(true);
    try {
      await downloadFile('/data/export/all', 'gutgenome-export.json');
    } catch (e) {
      notify(errorMessage(e, 'The export failed. Try again.'), 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-medium">Import older records from a CSV file</h3>
        <p className="mt-1 text-sm text-muted">Useful if you kept a diary in Excel or another app. The whole file is checked first. If any row has a problem, nothing is imported and the rows to fix are listed.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-[10rem_1fr]">
          <select className="input" value={kind} onChange={(e) => { setKind(e.target.value); setRowErrors([]); }} aria-label="What the file contains">
            {KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
          </select>
          <input ref={input} type="file" accept=".csv,text/csv" className="input py-1.5 text-sm file:mr-3 file:rounded file:border-0 file:bg-sunken file:px-2 file:py-1 file:text-sm"
            aria-label="CSV file" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setRowErrors([]); }} />
        </div>
        <p className="mt-2 text-xs text-muted">
          Columns: <code className="rounded bg-sunken px-1">{spec.columns}</code>. Dates look like 2026-11-20 or 2026-11-20 08:30. Up to 1000 rows and 256 KB.{' '}
          <button type="button" className="text-primary underline" onClick={() => downloadFile(`/data/import/template/${kind}`).catch((e) => notify(errorMessage(e), 'error'))}>Download a sample file</button>
        </p>
        <button className="btn-primary mt-3" disabled={!file || importFile.isPending} onClick={() => importFile.mutate()}>
          <FileUp className="h-4 w-4" /> {importFile.isPending ? 'Importing' : 'Import file'}
        </button>
        {rowErrors.length > 0 && (
          <div className="mt-3 rounded-md border border-danger/40 bg-danger/5 p-3 text-sm" role="alert">
            <p className="font-medium">Rows to fix</p>
            <ul className="mt-1 space-y-0.5 text-muted">
              {rowErrors.map((r) => <li key={`${r.line}-${r.message}`}><span className="num">Line {r.line}</span>: {r.message}</li>)}
            </ul>
          </div>
        )}
      </div>
      <div className="border-t border-line pt-5">
        <h3 className="text-sm font-medium">Download everything</h3>
        <p className="mt-1 text-sm text-muted">One JSON file with your profile, every record, saved foods, gut scores and predictions. Single record types can also be downloaded as CSV from the Reports page.</p>
        <button className="btn-quiet mt-3" onClick={exportAll} disabled={exporting}><Download className="h-4 w-4" /> {exporting ? 'Preparing' : 'Download my data (JSON)'}</button>
      </div>
    </div>
  );
}
