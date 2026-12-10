import { Minus, Plus, Search, X } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useBadges, useFoods } from '../../hooks/useData';
import type { Food } from '../../types';
import { CATEGORY_LABELS, rankFoods } from '../../utils/foodSearch';
import { FodmapLightDots, PersonalBadge } from '../common/FoodChip';
import { FoodImage } from '../common/FoodImage';

export interface PickedFood { foodId?: string; name: string; quantity: number; unit: 'serving' | 'g' | 'ml' | 'piece' | 'cup' }

export const foodLocalName = (f: Food, lang?: string) => (lang === 'ta' ? f.names.ta : lang === 'hi' ? f.names.hi : null);

// Search the catalogue in English, Tamil or Hindi, then adjust servings. Custom foods are allowed too.
export function FoodPicker({ value, onChange, servingsOnly = false }: { value: PickedFood[]; onChange: (v: PickedFood[]) => void; servingsOnly?: boolean }) {
  const foods = useFoods();
  const badges = useBadges();
  const { user } = useAuth();
  const lang = user?.preferences?.language;
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const listId = useId();
  const byId = useMemo(() => new Map((foods.data ?? []).map((f) => [f.id, f])), [foods.data]);

  const results = useMemo(() => (q.trim() ? rankFoods(foods.data ?? [], q).slice(0, 10) : []), [q, foods.data]);

  const add = (f: Food) => {
    if (!value.some((v) => v.foodId === f.id)) onChange([...value, { foodId: f.id, name: f.name, quantity: 1, unit: 'serving' }]);
    setQ('');
    setActive(0);
  };
  const addCustom = () => {
    const name = q.trim();
    if (name) onChange([...value, { name, quantity: 1, unit: 'serving' }]);
    setQ('');
  };
  const update = (i: number, patch: Partial<PickedFood>) => onChange(value.map((v, j) => (j === i ? { ...v, ...patch } : v)));

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
        <input className="input pl-9" placeholder="Search meals, snacks or drinks: dosa, தயிர், पोहा, cola" value={q}
          onChange={(e) => { setQ(e.target.value); setActive(0); }}
          aria-label="Search foods" role="combobox" aria-expanded={!!q.trim()} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, Math.max(results.length - 1, 0))); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            else if (e.key === 'Escape') setQ('');
            else if (e.key === 'Enter') {
              e.preventDefault();
              results[active] ? add(results[active]) : servingsOnly ? undefined : addCustom();
            }
          }} />
        {q.trim() && (
          <ul id={listId} className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-md border border-line bg-surface py-1 shadow-lg" role="listbox" aria-label="Matching foods">
            {results.map((f, i) => (
              <li key={f.id} role="presentation">
                <button type="button" tabIndex={-1} id={`${listId}-${i}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => add(f)} className={`flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm ${i === active ? 'bg-sunken' : ''}`}>
                  <FoodImage food={f} size="sm" />
                  <FodmapLightDots light={f.fodmapLight} />
                  <span className="min-w-0 flex-1">
                    {f.name} {foodLocalName(f, lang) && <span className="text-muted">{foodLocalName(f, lang)}</span>}
                    <span className="block text-xs text-muted">{f.custom ? 'Saved food' : CATEGORY_LABELS[f.category] ?? f.category}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted">{f.serving}</span>
                </button>
              </li>
            ))}
            {results.length === 0 && <li role="presentation" className="px-3 py-2 text-sm text-muted">No food in the catalogue matches "{q.trim()}".</li>}
            {!servingsOnly && (
              <li role="presentation">
                <button type="button" tabIndex={-1} onClick={addCustom} className="w-full px-3 py-2 text-left text-sm text-secondary hover:bg-sunken">Add "{q.trim()}" as a one-off food (no nutrition data)</button>
              </li>
            )}
          </ul>
        )}
      </div>

      {value.length > 0 && (
        <ul className="mt-3 divide-y divide-line rounded-md border border-line">
          {value.map((v, i) => {
            const f = v.foodId ? byId.get(v.foodId) : undefined;
            const badge = v.foodId ? badges.data?.badges[v.foodId]?.badge : undefined;
            return (
              <li key={`${v.foodId ?? v.name}-${i}`} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <FoodImage food={f} size="sm" />
                {f && <FodmapLightDots light={f.fodmapLight} />}
                <span className="min-w-0 flex-1 text-sm">
                  {v.name}
                  <span className="block text-xs text-muted">{f ? `1 serving = ${f.serving}${f.custom ? ' (saved food)' : ''}` : 'One-off food, no nutrition data'}</span>
                </span>
                {badge && <PersonalBadge badge={badge} small />}
                <div className="flex items-center gap-1">
                  <button type="button" className="btn-ghost p-1" aria-label={`Less ${v.name}`} onClick={() => update(i, { quantity: Math.max(v.unit === 'serving' ? 0.5 : 10, +(v.quantity - (v.unit === 'serving' ? 0.5 : 10)).toFixed(2)) })}><Minus className="h-3.5 w-3.5" /></button>
                  <input className="input num w-16 px-2 py-1 text-center" inputMode="decimal" aria-label={`Amount of ${v.name}`} value={v.quantity} onChange={(e) => update(i, { quantity: Number(e.target.value) || 0 })} />
                  <button type="button" className="btn-ghost p-1" aria-label={`More ${v.name}`} onClick={() => update(i, { quantity: +(v.quantity + (v.unit === 'serving' ? 0.5 : 10)).toFixed(2) })}><Plus className="h-3.5 w-3.5" /></button>
                  {servingsOnly ? <span className="text-xs text-muted">serving</span> : (
                    <select className="input w-auto px-2 py-1" aria-label={`Unit for ${v.name}`} value={v.unit} onChange={(e) => update(i, { unit: e.target.value as PickedFood['unit'] })}>
                      <option value="serving">serving</option>
                      <option value="g">g</option>
                      <option value="ml">ml</option>
                    </select>
                  )}
                </div>
                <button type="button" className="btn-ghost p-1" aria-label={`Remove ${v.name}`} onClick={() => onChange(value.filter((_, j) => j !== i))}><X className="h-4 w-4" /></button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
