// Meal score (0-100) for a single meal. Version "meal-1.1". Every point comes from a named part:
//   Food quality   40  foods tagged vegetable, fruit, high-fibre, millet, whole-grain, fermented or legume
//                      count +1, foods tagged fried, high-fat, refined, added-sugar, processed or alcohol
//                      count -1, mapped onto 0..1
//   Plant variety  20  distinct plant ingredients in the meal, 5 or more gets full marks
//   Fibre          20  estimated fibre, 8 g or more gets full marks
//   Protein        10  estimated protein, 15 g or more gets full marks
//   Portion        10  large portions get half marks
// FODMAP level is NOT part of this score. Whether FODMAPs matter is personal, so that lives in the
// trigger analysis instead.
// 1.1 (December 2026): added-sugar, processed and alcohol joined the negative tags when the catalogue
// grew to include soft drinks, packaged snacks and alcohol.
export const MEAL_SCORE_VERSION = 'meal-1.1';

const GOOD_TAGS = ['vegetable', 'fruit', 'high-fibre', 'millet', 'whole-grain', 'fermented', 'legume'];
const BAD_TAGS = ['fried', 'high-fat', 'refined', 'added-sugar', 'processed', 'alcohol'];

export function mealQuality(items: { tags?: string[] }[]): number {
  if (!items.length) return 0.5;
  let sum = 0;
  for (const it of items) {
    const good = (it.tags ?? []).some((t) => GOOD_TAGS.includes(t));
    const bad = (it.tags ?? []).some((t) => BAD_TAGS.includes(t));
    sum += good && !bad ? 1 : bad && !good ? -1 : 0;
  }
  return (sum / items.length + 1) / 2;
}

export interface MealScoreParts {
  quality: number;
  plantVariety: number;
  fibre: number;
  protein: number;
  portion: number;
}

export function scoreMeal(
  items: { tags?: string[]; plants?: string[] }[],
  totals: { fibreG?: number; proteinG?: number },
  portionSize: string = 'medium',
) {
  const plants = new Set(items.flatMap((i) => i.plants ?? []));
  const parts: MealScoreParts = {
    quality: Math.round(mealQuality(items) * 40),
    plantVariety: Math.round(Math.min(plants.size / 5, 1) * 20),
    fibre: Math.round(Math.min((totals.fibreG ?? 0) / 8, 1) * 20),
    protein: Math.round(Math.min((totals.proteinG ?? 0) / 15, 1) * 10),
    portion: portionSize === 'large' ? 5 : 10,
  };
  const score = parts.quality + parts.plantVariety + parts.fibre + parts.protein + parts.portion;
  return { score, parts, plants: [...plants], version: MEAL_SCORE_VERSION };
}
