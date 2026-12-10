import { useQuery } from '@tanstack/react-query';
import { get } from '../../services/api';
import { ErrorBlock, LoadingBlock } from '../common/States';

interface Cell { day: string; records: number; kinds: string[]; maxSeverity: number }

const KIND_LABEL: Record<string, string> = { meal: 'meals', symptom: 'symptoms', water: 'water', sleep: 'sleep', mood: 'mood', stool: 'stool' };
const WEEKDAYS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];

// Shade follows how many kinds of record were saved that day (0 to 6), not the raw count,
// so ten glasses of water do not outweigh a day with meals, sleep and mood all logged.
function shade(c: Cell) {
  if (!c.records) return 'bg-sunken';
  const n = c.kinds.length;
  return n >= 5 ? 'bg-primary' : n >= 3 ? 'bg-primary/70' : n >= 2 ? 'bg-primary/45' : 'bg-primary/25';
}

export function LoggingCalendar({ days = 182 }: { days?: number }) {
  const q = useQuery({ queryKey: ['logging-calendar', days], queryFn: () => get<{ days: Cell[]; activeDays: number; streak: number }>('/dashboard/logging-calendar', { days }) });
  if (q.isLoading) return <LoadingBlock rows={2} />;
  if (q.isError || !q.data) return <ErrorBlock error={q.error} onRetry={() => q.refetch()} />;

  // Pad the start so every column is one Monday-to-Sunday week.
  const first = new Date(`${q.data.days[0].day}T12:00:00`);
  const pad = (first.getDay() + 6) % 7;
  const cells: (Cell | null)[] = [...Array(pad).fill(null), ...q.data.days];
  const weeks: (Cell | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const monthOf = (w: (Cell | null)[]) => w.find(Boolean)?.day.slice(0, 7);

  return (
    <div>
      <p className="mb-3 text-sm text-muted">
        <span className="num text-ink">{q.data.activeDays}</span> days with records in the last {Math.round(days / 30)} months.
        {q.data.streak > 1 && <> Current streak <span className="num text-ink">{q.data.streak}</span> days.</>}
      </p>
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-[3px]" role="img" aria-label={`Logging calendar: ${q.data.activeDays} active days, current streak ${q.data.streak} days`}>
          <div className="mr-1 grid grid-rows-[repeat(7,11px)] gap-[3px] pt-4 text-[10px] leading-[11px] text-muted" aria-hidden>
            {WEEKDAYS.map((d, i) => <span key={i}>{d}</span>)}
          </div>
          {weeks.map((w, i) => (
            <div key={i} className="flex flex-col gap-[3px]">
              <span className="h-[13px] text-[10px] leading-none text-muted" aria-hidden>
                {monthOf(w) !== monthOf(weeks[i - 1] ?? []) ? new Date(`${monthOf(w)}-01T12:00:00`).toLocaleDateString('en-IN', { month: 'short' }) : ''}
              </span>
              {w.map((c, j) => c ? (
                <span key={c.day} className={`relative h-[11px] w-[11px] rounded-[2px] ${shade(c)}`}
                  title={`${new Date(`${c.day}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: ${c.records ? `${c.records} records (${c.kinds.map((k) => KIND_LABEL[k]).join(', ')})${c.maxSeverity >= 6 ? `, worst symptom ${c.maxSeverity}/10` : ''}` : 'nothing logged'}`}>
                  {c.maxSeverity >= 6 && <span className="absolute inset-[3px] rounded-full bg-warn" />}
                </span>
              ) : <span key={`pad-${j}`} className="h-[11px] w-[11px]" />)}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted" aria-hidden>
        <span className="flex items-center gap-1">Fewer <span className="h-[11px] w-[11px] rounded-[2px] bg-sunken" /><span className="h-[11px] w-[11px] rounded-[2px] bg-primary/25" /><span className="h-[11px] w-[11px] rounded-[2px] bg-primary/45" /><span className="h-[11px] w-[11px] rounded-[2px] bg-primary/70" /><span className="h-[11px] w-[11px] rounded-[2px] bg-primary" /> More kinds logged</span>
        <span className="flex items-center gap-1"><span className="h-[5px] w-[5px] rounded-full bg-warn" /> Symptom of 6/10 or worse</span>
      </div>
    </div>
  );
}
