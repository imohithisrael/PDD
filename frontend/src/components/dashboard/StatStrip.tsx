import type { ReactNode } from 'react';

// A row of key numbers separated by hairlines, instead of a grid of identical cards.
// The 1px gap shows the background colour through, so lines line up at every screen width.
export function StatStrip({ items }: { items: { label: string; value: ReactNode; sub?: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-3 xl:grid-cols-6">
      {items.map((it, i) => (
        <div key={i} className="min-w-0 bg-surface px-4 py-3.5">
          <dt className="text-xs text-muted">{it.label}</dt>
          <dd className="num mt-1 text-xl font-semibold text-ink">{it.value}</dd>
          {it.sub && <dd className="mt-0.5 text-xs text-muted">{it.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}
