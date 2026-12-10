import { FOODS, fitsDiet, fodmapLight, type Food } from '../data/foods.js';
import { scoreMeal } from './mealScore.js';

// One-day meal plan from the catalogue. The plan is reproducible: the same date, settings and variant
// always give the same plan, because the "random" choices come from a seeded generator.
function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
const hash = (str: string) => [...str].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

// Each slot is built from a "base" (the main item) plus optional sides.
const SLOTS: { slot: string; bases: string[]; sides: string[]; hour: number }[] = [
  { slot: 'breakfast', bases: ['fermented-batter', 'millet', 'wheat', 'rice', 'breakfast-cereal'], sides: ['side', 'lentil-curry', 'fruit', 'beverage', 'egg', 'dairy'], hour: 8 },
  { slot: 'lunch', bases: ['rice', 'rice-dish', 'wheat', 'millet'], sides: ['lentil-curry', 'vegetable', 'legume', 'dairy', 'meat', 'fish', 'dairy-curry'], hour: 13 },
  { slot: 'snack', bases: ['fruit', 'nuts', 'beverage', 'juice', 'legume'], sides: [], hour: 17 },
  { slot: 'dinner', bases: ['wheat', 'millet', 'rice', 'fermented-batter'], sides: ['vegetable', 'lentil-curry', 'legume', 'soup', 'meat', 'fish'], hour: 20 },
];

const PLAN_EXCLUDED_TAGS = ['fried', 'added-sugar', 'processed', 'carbonated', 'alcohol'];

export interface PlanOptions {
  dietType?: string;
  lowFodmap: boolean;
  avoid: Set<string>; // personal trigger foods
  date: string;
  variant: number;
}

export function buildMealPlan(opts: PlanOptions) {
  const rand = seeded(hash(`${opts.date}|${opts.variant}|${opts.dietType}|${opts.lowFodmap}`));
  // The plan only suggests everyday foods, so fried, sugary, packaged, fizzy and alcoholic items are left out.
  const allowed = FOODS.filter(
    (f) =>
      fitsDiet(f, opts.dietType) &&
      !opts.avoid.has(f.id) &&
      (!opts.lowFodmap || f.fodmap === 0) &&
      !f.tags.some((t) => PLAN_EXCLUDED_TAGS.includes(t)),
  );
  const used = new Set<string>();
  const pick = (cats: string[]) => {
    const pool = allowed.filter((f) => cats.includes(f.category) && !used.has(f.id));
    if (!pool.length) return null;
    // Prefer foods that add fibre or plants, then pick at random among the top half.
    const ranked = pool
      .map((f) => ({ f, w: f.nutrition.fibreG + f.plants.length + (f.tags.includes('fermented') ? 2 : 0) + rand() * 4 }))
      .sort((a, b) => b.w - a.w);
    const choice = ranked[Math.floor(rand() * Math.max(1, Math.ceil(ranked.length / 2)))].f;
    used.add(choice.id);
    return choice;
  };

  const meals = SLOTS.map(({ slot, bases, sides, hour }) => {
    const foods: Food[] = [];
    const base = pick(bases);
    if (base) foods.push(base);
    const sideCount = slot === 'snack' ? 0 : slot === 'breakfast' ? 1 : 2;
    for (let i = 0; i < sideCount; i++) {
      const s = pick(sides);
      if (s) foods.push(s);
    }
    const totals = foods.reduce(
      (t, f) => ({ kcal: t.kcal + f.nutrition.kcal, proteinG: t.proteinG + f.nutrition.proteinG, fibreG: t.fibreG + f.nutrition.fibreG }),
      { kcal: 0, proteinG: 0, fibreG: 0 },
    );
    const score = scoreMeal(foods, totals, 'medium');
    return {
      slot,
      suggestedTime: `${String(hour).padStart(2, '0')}:00`,
      foods: foods.map((f) => ({ id: f.id, name: f.name, names: f.names, serving: f.serving, fodmapLight: fodmapLight(f.fodmap), tags: f.tags })),
      totals: { kcal: Math.round(totals.kcal), proteinG: Math.round(totals.proteinG * 10) / 10, fibreG: Math.round(totals.fibreG * 10) / 10 },
      mealScore: score.score,
      plants: score.plants,
    };
  });

  const plants = new Set(meals.flatMap((m) => m.plants));
  const day = meals.reduce((t, m) => ({ kcal: t.kcal + m.totals.kcal, proteinG: t.proteinG + m.totals.proteinG, fibreG: t.fibreG + m.totals.fibreG }), { kcal: 0, proteinG: 0, fibreG: 0 });
  return { date: opts.date, variant: opts.variant, meals, dayTotals: { ...day, proteinG: Math.round(day.proteinG), fibreG: Math.round(day.fibreG) }, plantCount: plants.size };
}
