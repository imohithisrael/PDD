import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Drawer } from '../../components/common/Drawer';
import { FoodChip } from '../../components/common/FoodChip';
import { PageHeader } from '../../components/common/PageHeader';
import { QueryState } from '../../components/common/States';
import { useAuth } from '../../context/AuthContext';
import { MealForm } from '../../features/forms';
import { useBadges, useFoods } from '../../hooks/useData';
import { get } from '../../services/api';
import type { Meal } from '../../types';
import { sentence } from '../../utils/format';

export default function MealPlan() {
  const { user } = useAuth();
  const lang = user?.preferences?.language;
  const [lowFodmap, setLowFodmap] = useState(false);
  const [excludeTriggers, setExcludeTriggers] = useState(true);
  const [variant, setVariant] = useState(0);
  const [logging, setLogging] = useState<any>(null);
  const badges = useBadges();
  const foods = useFoods();
  // The plan lists left-out foods by id; show their names.
  const nameOf = (id: string) => foods.data?.find((f) => f.id === id)?.name ?? id;
  const q = useQuery({ queryKey: ['meal-plan', lowFodmap, excludeTriggers, variant], queryFn: () => get('/meal-plan', { lowFodmap, excludeTriggers, variant }) });
  return (
    <>
      <PageHeader title="Meal planner" description="A day of Indian meals from the GutGenome catalogue that fits your diet type. It can leave out your own trigger foods and switch to low-FODMAP foods only."
        actions={<button className="btn-quiet" onClick={() => setVariant(variant + 1)}><RefreshCw className="h-4 w-4" /> Another plan</button>} />
      <div className="mb-6 flex flex-wrap gap-5 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={lowFodmap} onChange={(e) => { setLowFodmap(e.target.checked); setVariant(0); }} /> Low-FODMAP foods only</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={excludeTriggers} onChange={(e) => setExcludeTriggers(e.target.checked)} /> Leave out my likely trigger foods</label>
      </div>
      <QueryState query={q}>
        {(p: any) => (
          <>
            <div className="mb-5 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
              <span>Diet: {sentence(p.dietType)}</span>
              <span className="num">About {p.dayTotals.kcal} kcal, {p.dayTotals.proteinG} g protein, {p.dayTotals.fibreG} g fibre</span>
              <span className="num">{p.plantCount} different plants</span>
              {p.excludedTriggers.length > 0 && <span>Left out: {p.excludedTriggers.map(nameOf).join(', ')}</span>}
              {excludeTriggers && !p.personalised && <span>Personal triggers are unavailable right now.</span>}
            </div>
            <ol className="divide-y divide-line rounded-md border border-line bg-surface">
              {p.meals.map((m: any) => (
                <li key={m.slot} className="grid gap-3 px-4 py-4 sm:grid-cols-[8rem_1fr_auto] sm:items-center">
                  <div>
                    <p className="font-medium">{sentence(m.slot)}</p>
                    <p className="num text-xs text-muted">around {m.suggestedTime}</p>
                  </div>
                  <div>
                    <div className="flex flex-wrap gap-1.5">
                      {m.foods.map((f: any) => <FoodChip key={f.id} picture foodId={f.id} name={f.name} light={f.fodmapLight} badge={badges.data?.badges[f.id]?.badge} sub={lang === 'ta' ? f.names.ta : lang === 'hi' ? f.names.hi : undefined} />)}
                    </div>
                    <p className="num mt-1.5 text-xs text-muted">Meal score {m.mealScore}, {m.totals.kcal} kcal, {m.totals.fibreG} g fibre</p>
                  </div>
                  <button className="btn-quiet" onClick={() => setLogging(m)}>Log this meal</button>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-sm text-muted">{p.note}</p>
          </>
        )}
      </QueryState>
      <Drawer open={!!logging} onClose={() => setLogging(null)} title="Log a meal">
        {logging && <MealForm close={() => setLogging(null)} preset={{ foods: logging.foods.map((f: any) => ({ foodId: f.id, name: f.name, quantity: 1, unit: 'serving' })), category: (logging.slot === 'snack' ? 'snack' : logging.slot) as Meal['mealCategory'] }} />}
      </Drawer>
    </>
  );
}
