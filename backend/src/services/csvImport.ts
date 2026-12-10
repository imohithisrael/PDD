import { z } from 'zod';
import { parseCsvLine } from '../data/foods.js';
import { HydrationLog, MoodLog, SleepLog, Symptom } from '../models/Tracking.js';
import { SYMPTOM_TYPES } from '../validators/index.js';

// CSV import for people moving over from a notebook, a spreadsheet or another app. Each kind of record
// has a fixed header. The whole file is checked first and nothing is saved unless every row is valid,
// so a half-imported file never leaves the history in a mixed state.

export const MAX_IMPORT_ROWS = 1000;
export const MAX_IMPORT_BYTES = 256 * 1024;

const MAX_FUTURE_MS = 5 * 60 * 1000;
const EARLIEST = Date.UTC(2000, 0, 1);

// "2026-11-20", "2026-11-20 08:30" or a full ISO timestamp. A plain date is read as noon so the record
// lands on the same calendar day in every Indian time zone.
const csvDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/, 'Use a date like 2026-11-20 or 2026-11-20 08:30')
  .transform((s) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T12:00:00` : s.replace(' ', 'T')))
  .refine((d) => !Number.isNaN(d.getTime()), 'Not a real date')
  .refine((d) => d.getTime() >= EARLIEST, 'Dates before 2000 are not accepted')
  .refine((d) => d.getTime() <= Date.now() + MAX_FUTURE_MS, 'Date cannot be in the future');

const num = (min: number, max: number, int = true) =>
  z
    .string()
    .trim()
    .regex(/^-?\d+(\.\d+)?$/, 'Must be a number')
    .transform(Number)
    .pipe(int ? z.number().int(`Must be a whole number from ${min} to ${max}`).min(min).max(max) : z.number().min(min).max(max));

export const IMPORT_KINDS = {
  water: {
    label: 'Water',
    header: ['date', 'amount_ml'],
    row: z.object({ date: csvDate, amount_ml: num(1, 5000, false) }),
    toDoc: (r: any) => ({ quantity: r.amount_ml, unit: 'ml', quantityMl: Math.round(r.amount_ml), recordedAt: r.date }),
    model: HydrationLog,
  },
  sleep: {
    label: 'Sleep',
    header: ['date', 'hours', 'quality'],
    row: z.object({ date: csvDate, hours: num(0, 24, false), quality: num(1, 5) }),
    toDoc: (r: any) => ({ sleepDuration: r.hours, sleepQuality: r.quality, recordedAt: r.date }),
    model: SleepLog,
  },
  mood: {
    label: 'Mood and stress',
    header: ['date', 'mood', 'stress'],
    row: z.object({ date: csvDate, mood: num(1, 5), stress: num(1, 10) }),
    toDoc: (r: any) => ({ mood: r.mood, stressLevel: r.stress, recordedAt: r.date }),
    model: MoodLog,
  },
  symptoms: {
    label: 'Symptoms',
    header: ['date', 'symptom', 'severity'],
    row: z.object({
      date: csvDate,
      symptom: z.string().trim().toLowerCase().pipe(z.enum(SYMPTOM_TYPES, { error: `Symptom must be one of ${SYMPTOM_TYPES.join(', ')}` })),
      severity: num(1, 10),
    }),
    toDoc: (r: any) => ({ symptomType: r.symptom, severity: r.severity, date: r.date }),
    model: Symptom,
  },
} as const;

export type ImportKind = keyof typeof IMPORT_KINDS;
export interface RowError { line: number; message: string }

// Checks the bytes before anything else: real text, no binary content, no more rows than allowed.
export function readCsvText(buf: Buffer) {
  if (buf.includes(0)) return { error: 'The file is not a text CSV file' };
  const text = buf.toString('utf8');
  if (text.includes('�')) return { error: 'The file is not valid UTF-8 text. Save it as "CSV UTF-8" and try again' };
  return { text: text.replace(/^﻿/, '') };
}

export function parseImport(kind: ImportKind, text: string) {
  const spec = IMPORT_KINDS[kind];
  const lines = text.split(/\r?\n/);
  const header = parseCsvLine(lines[0] ?? '').map((h) => h.toLowerCase());
  if (header.join(',') !== spec.header.join(',')) {
    return { errors: [{ line: 1, message: `The first row must be exactly: ${spec.header.join(',')}` }], docs: [] };
  }
  const body = lines.slice(1).map((l, i) => ({ line: i + 2, l })).filter(({ l }) => l.trim());
  if (!body.length) return { errors: [{ line: 2, message: 'The file has a header but no rows' }], docs: [] };
  if (body.length > MAX_IMPORT_ROWS) return { errors: [{ line: MAX_IMPORT_ROWS + 2, message: `Import at most ${MAX_IMPORT_ROWS} rows at a time` }], docs: [] };

  const errors: RowError[] = [];
  const docs: Record<string, unknown>[] = [];
  for (const { line, l } of body) {
    const cells = parseCsvLine(l);
    if (cells.length !== spec.header.length) {
      errors.push({ line, message: `Expected ${spec.header.length} values, found ${cells.length}` });
      continue;
    }
    const parsed = (spec.row as z.ZodTypeAny).safeParse(Object.fromEntries(spec.header.map((h, i) => [h, cells[i]])));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      errors.push({ line, message: `${issue.path.join('.')}: ${issue.message}` });
    } else docs.push(spec.toDoc(parsed.data));
  }
  return { errors, docs };
}

export function templateCsv(kind: ImportKind) {
  const examples: Record<ImportKind, string[]> = {
    water: ['2026-11-20 08:00,250', '2026-11-20 13:30,500'],
    sleep: ['2026-11-20,7.5,4', '2026-11-21,6,3'],
    mood: ['2026-11-20 21:00,4,3', '2026-11-21 21:00,3,7'],
    symptoms: ['2026-11-20 14:10,bloating,5', '2026-11-21 22:40,acidity,4'],
  };
  return [IMPORT_KINDS[kind].header.join(','), ...examples[kind]].join('\n') + '\n';
}
