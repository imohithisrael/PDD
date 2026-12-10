import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Pagination as P } from '../../types';

export function Pagination({ meta, onPage }: { meta?: P; onPage: (p: number) => void }) {
  if (!meta || meta.pages <= 1) return null;
  return (
    <nav className="mt-3 flex items-center justify-between text-sm text-muted" aria-label="Pages">
      <span className="num">{meta.total} records</span>
      <div className="flex items-center gap-1">
        <button className="btn-ghost px-2 py-1" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="num px-2">Page {meta.page} of {meta.pages}</span>
        <button className="btn-ghost px-2 py-1" disabled={meta.page >= meta.pages} onClick={() => onPage(meta.page + 1)} aria-label="Next page">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </nav>
  );
}
