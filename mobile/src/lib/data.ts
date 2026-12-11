import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api, errorMessage, get } from './api';
import { useToast } from './toast';
import type { Badge, Food } from './types';

// The food catalogue never changes during a session, so it is loaded once. The user's saved foods are
// loaded separately and placed first, so the picker, simulator and guide all see one list.
export function useCatalogue() {
  return useQuery({ queryKey: ['foods'], queryFn: () => get<Food[]>('/foods'), staleTime: Infinity });
}

export function useMyFoods() {
  return useQuery({ queryKey: ['my-foods'], queryFn: () => get<Food[]>('/my-foods/as-catalogue'), staleTime: 60_000 });
}

export function useFoods() {
  const catalogue = useCatalogue();
  const mine = useMyFoods();
  const data = useMemo(() => (catalogue.data ? [...(mine.data ?? []), ...catalogue.data] : undefined), [catalogue.data, mine.data]);
  return { ...catalogue, data };
}

// Personal food badges depend on the AI service. If it is down, screens still work without badges.
export function useBadges() {
  return useQuery({
    queryKey: ['badges'],
    queryFn: () => get<{ badges: Record<string, { badge: Badge; exposures: number; reactions: number; reactionRate: number }> }>('/ai/food-badges'),
    retry: false,
    staleTime: 60_000,
  });
}

// After any record changes, everything calculated from records is fetched again. The gut score is
// recalculated by the API just after a save, so the score views are refreshed once more a moment later.
const SCORE_KEYS = new Set(['overview', 'analytics', 'twin', 'recent-activity']);
export function useRefreshAfterChange() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'foods' });
    setTimeout(() => qc.invalidateQueries({ predicate: (q) => SCORE_KEYS.has(String(q.queryKey[0])) }), 1200);
  };
}

// Shared save logic for every tracker form: create or update, show the API's message, refresh.
export function useSaveRecord(endpoint: string, id: string | undefined, onDone: () => void) {
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: async (body: unknown) => {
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
