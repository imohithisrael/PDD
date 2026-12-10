import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { errorMessage } from '../../services/api';
import { FoodImage } from './FoodImage';

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-sunken ${className}`} />;
}

export function LoadingBlock({ rows = 4, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-3 py-2">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={`h-4 ${i % 3 === 2 ? 'w-2/3' : 'w-full'}`} />
      ))}
    </div>
  );
}

export function ErrorBlock({ error, onRetry, title = 'This section could not load' }: { error: unknown; onRetry?: () => void; title?: string }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-md border border-danger/30 bg-danger/5 px-4 py-3 text-sm">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
      <div className="flex-1">
        <p className="font-medium text-ink">{title}</p>
        <p className="text-muted">{errorMessage(error)}</p>
      </div>
      {onRetry && (
        <button className="btn-quiet py-1.5" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" /> Try again
        </button>
      )}
    </div>
  );
}

// `picture` is a food id from the catalogue, or 'other' for a plain plate.
export function EmptyState({ title, children, action, picture }: { title: string; children?: ReactNode; action?: ReactNode; picture?: string }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-md border border-dashed border-line px-5 py-6 sm:flex-row sm:items-center">
      {picture && <FoodImage food={picture === 'other' ? null : { id: picture, category: 'other' }} size="lg" />}
      <div className="flex flex-col items-start gap-2">
        <p className="font-medium text-ink">{title}</p>
        {children && <div className="max-w-prose text-sm text-muted">{children}</div>}
        {action && <div className="mt-1">{action}</div>}
      </div>
    </div>
  );
}

// Renders loading, error and empty states for a react-query result, then the content.
export function QueryState<T>({ query, isEmpty, empty, children, rows }: {
  query: { isLoading: boolean; isError: boolean; error: unknown; data: T | undefined; refetch: () => unknown };
  isEmpty?: (d: T) => boolean;
  empty?: ReactNode;
  children: (data: T) => ReactNode;
  rows?: number;
}) {
  if (query.isLoading) return <LoadingBlock rows={rows} />;
  if (query.isError) return <ErrorBlock error={query.error} onRetry={() => query.refetch()} />;
  if (query.data === undefined) return null;
  if (isEmpty?.(query.data)) return <>{empty}</>;
  return <>{children(query.data)}</>;
}
