// Date and label helpers, shared by every screen. Same wording as the website.
export const fmtDate = (v: string | Date) => new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
export const fmtDateLong = (v: string | Date) => new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const fmtTime = (v: string | Date) => new Date(v).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
export const fmtDateTime = (v: string | Date) => `${fmtDate(v)}, ${fmtTime(v)}`;

export function relativeDay(v: string | Date) {
  const d = new Date(v);
  const today = new Date();
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(today) - start(d)) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return fmtDate(d);
}

// YYYY-MM-DD in local time.
export const dayKey = (d: Date = new Date()) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
// "08:30" in local time.
export const clock = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// "08:30" to a Date today at that time, for time pickers.
export function timeToDate(hhmm: string) {
  const [h, m] = (hhmm || '08:00').split(':').map(Number);
  const d = new Date();
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

export const titleCase = (s: string) => s.replace(/(^|[-\s])(\w)/g, (_m, sep, c) => (sep === '-' ? ' ' : sep) + c.toUpperCase());
export const sentence = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ') : s);

export const SYMPTOMS = [
  { value: 'bloating', label: 'Bloating' },
  { value: 'abdominal-discomfort', label: 'Abdominal discomfort' },
  { value: 'acidity', label: 'Acidity or heartburn' },
  { value: 'gas', label: 'Gas' },
  { value: 'constipation', label: 'Constipation' },
  { value: 'diarrhoea', label: 'Diarrhoea' },
  { value: 'nausea', label: 'Nausea' },
];
export const symptomLabel = (v: string) => SYMPTOMS.find((s) => s.value === v)?.label ?? sentence(v);

export const MEAL_CATEGORIES = ['breakfast', 'lunch', 'dinner', 'snack', 'beverage'] as const;

export const BRISTOL = [
  { type: 1, label: 'Separate hard lumps', note: 'Often linked with constipation and slow transit.' },
  { type: 2, label: 'Lumpy and sausage-shaped', note: 'Leans toward constipation.' },
  { type: 3, label: 'Sausage with cracks on the surface', note: 'Within the usual range.' },
  { type: 4, label: 'Smooth, soft sausage or snake', note: 'Within the usual range.' },
  { type: 5, label: 'Soft blobs with clear edges', note: 'Toward the loose side of usual.' },
  { type: 6, label: 'Mushy, fluffy pieces with ragged edges', note: 'Leans toward diarrhoea.' },
  { type: 7, label: 'Watery, no solid pieces', note: 'Diarrhoea. Drink fluids, and see a doctor if it lasts more than a couple of days.' },
];

export const STOOL_COLOURS: { value: string; label: string; swatch: string; note?: string }[] = [
  { value: 'brown', label: 'Brown', swatch: '#7A4A21' },
  { value: 'light-brown', label: 'Light brown', swatch: '#A9743F' },
  { value: 'dark-brown', label: 'Dark brown', swatch: '#4A2C14' },
  { value: 'yellow', label: 'Yellow', swatch: '#C9A227' },
  { value: 'green', label: 'Green', swatch: '#5E7F2F', note: 'Often from green vegetables or food colouring.' },
  { value: 'pale', label: 'Pale or clay', swatch: '#CFC4B0', note: 'Pale stool that keeps happening is worth showing a doctor.' },
  { value: 'black', label: 'Black', swatch: '#1B1B1B', note: 'Iron tablets can do this. Otherwise, black tarry stool needs a doctor soon.' },
  { value: 'red', label: 'Red', swatch: '#9B1C1C', note: 'Beetroot can do this. Otherwise, blood in stool needs a doctor soon.' },
];

export const DISCLAIMER =
  'GutGenome is an educational and experimental digestive wellness tracking platform. Its calculations, recommendations and predictions are not clinically validated and must not be used to diagnose, treat or prevent medical conditions. Consult a qualified healthcare professional for medical advice.';
