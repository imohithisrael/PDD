import type { ReactNode } from 'react';

export function Field({ label, htmlFor, error, hint, children, className = '' }: { label: string; htmlFor?: string; error?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="label" htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <p className="field-error" role="alert">{error}</p> : hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

// A row of buttons that act like radio options. Good for small fixed choices (portion size, eating speed).
export function Segmented<T extends string | number>({ value, onChange, options, label }: { value: T | undefined; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded border border-line bg-sunken p-0.5">
      {options.map((o) => (
        <button
          type="button"
          key={String(o.value)}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded px-3 py-1.5 text-sm transition-colors ${value === o.value ? 'bg-surface font-medium text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// A 1-to-N scale picker (severity, stress, quality). Shows the number and the meaning of both ends.
export function ScalePicker({ value, onChange, min = 1, max = 10, low, high, label }: { value?: number; onChange: (v: number) => void; min?: number; max?: number; low: string; high: string; label: string }) {
  return (
    <div>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1">
        {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
          <button
            type="button"
            key={n}
            role="radio"
            aria-checked={value === n}
            onClick={() => onChange(n)}
            className={`num h-9 w-9 rounded border text-sm transition-colors ${value === n ? 'border-secondary bg-secondary text-white' : 'border-line bg-surface text-ink hover:border-secondary/60'}`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted" style={{ maxWidth: `${(max - min + 1) * 40}px` }}>
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}
