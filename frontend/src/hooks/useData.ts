import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { get } from '../services/api';
import type { Badge, Food } from '../types';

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

// Personal food badges depend on the AI service. If it is down, pages still work without badges.
export function useBadges() {
  return useQuery({
    queryKey: ['badges'],
    queryFn: () => get<{ badges: Record<string, { badge: Badge; exposures: number; reactions: number; reactionRate: number }> }>('/ai/food-badges'),
    retry: false,
    staleTime: 60_000,
  });
}

// After any record changes, everything that is calculated from records is refetched.
// The catalogue is left alone because it does not depend on records.
// The API recalculates the gut score just after a save returns, so the score-related views are
// refreshed once more a moment later to pick up the new value.
const SCORE_KEYS = new Set(['overview', 'analytics', 'twin', 'recent-activity']);
export function useRefreshAfterChange() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'foods' });
    window.setTimeout(() => qc.invalidateQueries({ predicate: (q) => SCORE_KEYS.has(String(q.queryKey[0])) }), 1200);
  };
}
