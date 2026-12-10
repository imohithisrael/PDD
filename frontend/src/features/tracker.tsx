import { useMutation, useQuery } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Drawer } from '../components/common/Drawer';
import { Pagination } from '../components/common/Pagination';
import { EmptyState, ErrorBlock, LoadingBlock } from '../components/common/States';
import { useToast } from '../context/ToastContext';
import { useRefreshAfterChange } from '../hooks/useData';
import { del, errorMessage, getWithMeta } from '../services/api';
import type { Pagination as P } from '../types';

// "water entries" -> "water entry", "stool records" -> "stool", "meals" -> "meal", used in button names.
export function singular(label: string) {
  return label.replace(/ records?$/, '').replace(/ies$/, 'y').replace(/s$/, '');
}

export interface Column<T> { label: string; render: (row: T) => ReactNode; className?: string }

// One list-and-edit pattern shared by every tracker page, so paging, deleting and refreshing work the
// same way everywhere. Each page supplies its own columns and form.
export function RecordTable<T extends { _id: string }>({ endpoint, queryKey, params = {}, columns, label, renderForm, emptyText, addLabel, emptyPicture }: {
  endpoint: string;
  queryKey: string;
  params?: Record<string, unknown>;
  columns: Column<T>[];
  label: string;
  renderForm: (props: { initial?: T; close: () => void }) => ReactNode;
  emptyText: ReactNode;
  addLabel: string;
  emptyPicture?: string;
}) {
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<T | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<T | null>(null);
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const q = useQuery({ queryKey: [queryKey, endpoint, params, page], queryFn: () => getWithMeta<T[]>(endpoint, { ...params, page, limit: 15 }) });
  const remove = useMutation({
    mutationFn: (row: T) => del(`${endpoint}/${row._id}`),
    onSuccess: (r) => {
      notify(r.message);
      setDeleting(null);
      refresh();
    },
    onError: (e) => notify(errorMessage(e), 'error'),
  });

  const close = () => {
    setEditing(null);
    setAdding(false);
  };

  return (
    <div>
      <div className="mb-3 flex justify-end">
        <button className="btn-primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> {addLabel}</button>
      </div>
      {q.isLoading ? <LoadingBlock /> : q.isError ? <ErrorBlock error={q.error} onRetry={() => q.refetch()} /> : !q.data?.data.length ? (
        <EmptyState title={`No ${label} yet`} picture={emptyPicture} action={<button className="btn-quiet" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> {addLabel}</button>}>{emptyText}</EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto rounded-md border border-line bg-surface">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  {columns.map((c) => <th key={c.label} className={`px-3 py-2.5 font-medium ${c.className ?? ''}`}>{c.label}</th>)}
                  <th className="w-24 px-3 py-2.5"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {q.data.data.map((row) => (
                  <tr key={row._id} className="border-b border-line/70 last:border-0 hover:bg-sunken/50">
                    {columns.map((c) => <td key={c.label} className={`px-3 py-2.5 align-top ${c.className ?? ''}`}>{c.render(row)}</td>)}
                    <td className="px-3 py-2 text-right">
                      <button className="btn-ghost p-1.5" aria-label={`Edit this ${singular(label)} record`} onClick={() => setEditing(row)}><Pencil className="h-4 w-4" /></button>
                      <button className="btn-ghost p-1.5 text-danger" aria-label={`Delete this ${singular(label)} record`} onClick={() => setDeleting(row)}><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={q.data.meta?.pagination as P} onPage={setPage} />
        </>
      )}

      <Drawer open={adding || !!editing} onClose={close} title={editing ? `Edit ${singular(label)}` : addLabel}>
        {(adding || editing) && renderForm({ initial: editing ?? undefined, close })}
      </Drawer>
      <ConfirmDialog open={!!deleting} title={`Delete this ${singular(label)} record?`} onCancel={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting)} busy={remove.isPending}>
        It will be removed from your history, charts and future analyses. This cannot be undone.
      </ConfirmDialog>
    </div>
  );
}

// Shared save logic for tracker forms: create or update, show the API's message, refresh dependent data.
export function useSaveRecord(endpoint: string, id: string | undefined, onDone: () => void) {
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: async (body: unknown) => {
      const { api } = await import('../services/api');
      const r = id ? await api.put(`${endpoint}/${id}`, body) : await api.post(endpoint, body);
      return r.data as { message: string };
    },
    onSuccess: (r) => {
      notify(r.message);
      refresh();
      onDone();
    },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
}
