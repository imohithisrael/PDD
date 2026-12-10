import { Repeat } from 'lucide-react';
import { useState } from 'react';
import { Drawer } from '../../components/common/Drawer';
import { FoodChip, fodmapFromLevel } from '../../components/common/FoodChip';
import { PageHeader } from '../../components/common/PageHeader';
import { MealForm } from '../../features/forms';
import { RecordTable } from '../../features/tracker';
import { useBadges } from '../../hooks/useData';
import type { Meal } from '../../types';
import { MEAL_CATEGORIES, fmtDateTime, sentence } from '../../utils/format';

export default function Meals() {
  const badges = useBadges();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [again, setAgain] = useState<Meal | null>(null);
  const params = { q: q || undefined, mealCategory: category || undefined, from: from ? new Date(from).toISOString() : undefined, to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined };
  return (
    <>
      <PageHeader title="Meals" description="Every meal you have logged. Each food shows its estimated FODMAP level, and your personal badge once there is enough data." />
      <div className="mb-4 grid gap-2 sm:grid-cols-4">
        <input className="input" placeholder="Search foods" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search meals by food" />
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by meal">
          <option value="">All meals</option>
          {MEAL_CATEGORIES.map((c) => <option key={c} value={c}>{sentence(c)}</option>)}
        </select>
        <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
      </div>
      <RecordTable<Meal>
        endpoint="/meals"
        queryKey="meals"
        params={params}
        label="meals"
        emptyPicture="other"
        addLabel="Log a meal"
        emptyText={q || category || from || to ? 'No meals match these filters.' : 'Log what you ate, and GutGenome will start building your patterns.'}
        renderForm={(p) => <MealForm {...p} />}
        columns={[
          { label: 'When', className: 'whitespace-nowrap text-muted', render: (m) => <><span className="text-ink">{sentence(m.mealCategory)}</span><br />{fmtDateTime(m.mealTime)}</> },
          { label: 'Foods', render: (m) => (
            <div className="flex flex-wrap gap-1.5">
              {m.foodItems.map((f, i) => <FoodChip key={i} picture foodId={f.foodId} name={f.name} light={f.foodId ? fodmapFromLevel(f.fodmap) : undefined} badge={f.foodId ? badges.data?.badges[f.foodId]?.badge : undefined} sub={f.quantity !== 1 || f.unit !== 'serving' ? `x${f.quantity}${f.unit === 'serving' ? '' : ` ${f.unit}`}` : undefined} />)}
            </div>
          ) },
          { label: 'Meal score', className: 'num text-right', render: (m) => (m.mealScore != null ? m.mealScore : '-') },
          { label: 'kcal (est.)', className: 'num text-right text-muted', render: (m) => m.nutritionalEstimates?.kcal ?? '-' },
          { label: 'Repeat', render: (m) => (
            <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setAgain(m)} aria-label={`Log this ${m.mealCategory} again`} title="Log the same foods again">
              <Repeat className="h-3.5 w-3.5" /> Again
            </button>
          ) },
        ]}
      />
      <Drawer open={!!again} onClose={() => setAgain(null)} title="Log the same meal again">
        {again && (
          <MealForm
            close={() => setAgain(null)}
            preset={{ category: again.mealCategory, foods: again.foodItems.map((f) => ({ foodId: f.foodId, name: f.name, quantity: f.quantity, unit: f.unit as any })) }}
          />
        )}
      </Drawer>
      <p className="mt-4 text-xs text-muted">Meal score (0 to 100) adds up food quality, plant variety, fibre, protein and portion size. The model card page lists the exact points. Nutrition values are estimates.</p>
    </>
  );
}
