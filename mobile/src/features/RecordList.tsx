import { useMutation, useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Btn, Confirm, EmptyState, ErrorBlock, IconBtn, Loading, Pager, Sheet } from '../components/ui';
import { del, errorMessage, getWithMeta } from '../lib/api';
import { useRefreshAfterChange } from '../lib/data';
import { useTheme } from '../lib/theme';
import { useToast } from '../lib/toast';

// "water entries" -> "water entry", "stool records" -> "stool", "meals" -> "meal".
export function singular(label: string) {
  return label.replace(/ records?$/, '').replace(/ies$/, 'y').replace(/s$/, '');
}

export interface FormProps<T> { initial?: T; close: () => void }

// One list-and-edit pattern shared by every tracker screen, so paging, editing, deleting and refreshing
// work the same way everywhere. Each screen supplies how a row looks and which form edits it.
export function RecordList<T extends { _id: string }>({ endpoint, queryKey, params = {}, label, addLabel, emptyText, emptyPicture, renderRow, renderForm }: {
  endpoint: string; queryKey: string; params?: Record<string, unknown>; label: string; addLabel: string; emptyText: ReactNode; emptyPicture?: string;
  renderRow: (row: T) => ReactNode; renderForm: (p: FormProps<T>) => ReactNode;
}) {
  const { c } = useTheme();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<T | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<T | null>(null);
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const q = useQuery({ queryKey: [queryKey, endpoint, params, page], queryFn: () => getWithMeta<T[]>(endpoint, { ...params, page, limit: 15 }) });
  const remove = useMutation({
    mutationFn: (row: T) => del(`${endpoint}/${row._id}`),
    onSuccess: (r) => { notify(r.message); setDeleting(null); refresh(); },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  const close = () => { setEditing(null); setAdding(false); };
  const pages = q.data?.meta?.pagination?.pages ?? 1;

  return (
    <View>
      <Btn label={addLabel} icon="add" onPress={() => setAdding(true)} style={{ alignSelf: 'flex-start', marginBottom: 12 }} />
      {q.isLoading ? <Loading /> : q.isError ? <ErrorBlock error={q.error} onRetry={() => q.refetch()} /> : !q.data?.data.length ? (
        <EmptyState title={`No ${label} yet`} picture={emptyPicture}>{emptyText}</EmptyState>
      ) : (
        <>
          <View style={{ borderWidth: StyleSheet.hairlineWidth, borderColor: c.line, borderRadius: 10, overflow: 'hidden', backgroundColor: c.surface }}>
            {q.data.data.map((row, i) => (
              <View key={row._id} style={{ flexDirection: 'row', alignItems: 'flex-start', paddingLeft: 14, paddingRight: 4, paddingVertical: 12, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: c.line }}>
                <View style={{ flex: 1 }}>{renderRow(row)}</View>
                <IconBtn icon="create-outline" label={`Edit this ${singular(label)} record`} tone="muted" size={19} onPress={() => setEditing(row)} />
                <IconBtn icon="trash-outline" label={`Delete this ${singular(label)} record`} tone="danger" size={19} onPress={() => setDeleting(row)} />
              </View>
            ))}
          </View>
          <Pager page={page} pages={pages} onPage={setPage} />
        </>
      )}

      <Sheet open={adding || !!editing} onClose={close} title={editing ? `Edit ${singular(label)}` : addLabel}>
        {(adding || editing) && renderForm({ initial: editing ?? undefined, close })}
      </Sheet>
      <Confirm open={!!deleting} title={`Delete this ${singular(label)} record?`} onCancel={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting)} busy={remove.isPending}>
        It will be removed from your history, charts and future analyses. This cannot be undone.
      </Confirm>
    </View>
  );
}
