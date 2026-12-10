import { describe, expect, it } from 'vitest';
import { CATEGORIES, CATEGORY_GROUPS, FOODS, fitsDiet, getFood, parseFoodsCsv, searchFoods } from '../../src/data/foods.js';
import { bodyStats, suggestedWaterMl } from '../../src/services/body.js';
import { challengeVerdict } from '../../src/services/challenge.js';
import { acidityRules, foodFeatures, pickCatalogueFoods } from '../../src/services/mealFeatures.js';
import { buildMealPlan } from '../../src/services/planner.js';

describe('food catalogue', () => {
  it('has unique ids, Tamil and Hindi names, and sane values for every food', () => {
    expect(new Set(FOODS.map((f) => f.id)).size).toBe(FOODS.length);
    for (const f of FOODS) {
      expect(f.names.ta.length, f.id).toBeGreaterThan(0);
      expect(f.names.hi.length, f.id).toBeGreaterThan(0);
      expect(f.nutrition.kcal, f.id).toBeGreaterThanOrEqual(0); // soda water and black tea are close to zero
      expect(f.servingG, f.id).toBeGreaterThan(0);
      expect([0, 1, 2]).toContain(f.fodmap);
    }
  });

  it('searches in English, Tamil and Hindi and filters by FODMAP light', () => {
    expect(searchFoods({ q: 'dosa' }).length).toBeGreaterThanOrEqual(3);
    expect(searchFoods({ q: 'இட்லி' })[0].id).toBe('idli');
    expect(searchFoods({ q: 'दही' }).map((f) => f.id)).toContain('curd');
    expect(searchFoods({ fodmap: 'green' }).every((f) => f.fodmap === 0)).toBe(true);
  });

  it('covers meals, snacks, sweets, fruit and every kind of drink', () => {
    expect(FOODS.length).toBeGreaterThanOrEqual(350);
    const cats = new Set(FOODS.map((f) => f.category));
    for (const c of ['snack', 'street-food', 'sweet', 'fruit', 'juice', 'soft-drink', 'alcohol', 'fast-food', 'bakery']) expect(cats.has(c as any), c).toBe(true);
    // Every category belongs to exactly one filter group.
    const grouped = Object.values(CATEGORY_GROUPS).flat();
    expect([...grouped].sort()).toEqual([...CATEGORIES].sort());
  });

  it('ranks exact names and aliases above partial matches', () => {
    expect(searchFoods({ q: 'tea' })[0].id).toBe('masala-chai'); // alias
    expect(searchFoods({ q: 'dahi' })[0].id).toBe('curd');
    expect(searchFoods({ q: 'thayir' })[0].id).toBe('curd');
    expect(searchFoods({ q: 'Masala-Dosa ' })[0].id).toBe('masala-dosa');
    expect(searchFoods({ q: 'coke' })[0].id).toBe('cola');
    const idli = searchFoods({ q: 'idl' }).map((f) => f.id);
    expect(idli[0]).toBe('idli');
  });

  it('filters by category and returns nothing for gibberish', () => {
    const drinks = searchFoods({ category: 'soft-drink' });
    expect(drinks.length).toBeGreaterThan(3);
    expect(drinks.every((f) => f.category === 'soft-drink')).toBe(true);
    expect(searchFoods({ q: 'zzqqxx' })).toHaveLength(0);
  });

  it('rejects a catalogue file with a bad row and names the line', () => {
    const header = 'id,name,name_ta,name_hi,aliases,region,diet,category,serving,serving_g,kcal,protein_g,iron_mg,fibre_g,calcium_mg,vitamin_c_mg,fodmap,fat,spice,tags,plants';
    const good = 'tea-x,Tea,டீ,चाय,,pan-indian,vegan,beverage,1 cup,150,2,0,0,0,0,0,0,0,0,caffeine,tea';
    expect(parseFoodsCsv(`${header}\n${good}`)).toHaveLength(1);
    expect(parseFoodsCsv(`${header}\n${good.replace(',Tea,', ',"Tea, ""strong""",')}`)[0].name).toBe('Tea, "strong"');
    expect(() => parseFoodsCsv(`${header}\n${good.replace(',2,0,0', ',lots,0,0')}`)).toThrow(/line 2: kcal/);
    expect(() => parseFoodsCsv(`${header}\n${good.replace('caffeine', 'magic')}`)).toThrow(/unknown tag magic/);
    expect(() => parseFoodsCsv(`${header}\n${good}\n${good}`)).toThrow(/line 3: duplicate id/);
    expect(() => parseFoodsCsv(`${header}\n${good.replace('beverage', 'potion')}`)).toThrow(/category/);
    expect(() => parseFoodsCsv('id,name\nx,y')).toThrow(/header/);
  });

  it('keeps Jain plates free of root vegetables, honey and alcohol', () => {
    expect(fitsDiet(getFood('honey')!, 'jain')).toBe(false);
    expect(fitsDiet(getFood('wine')!, 'jain')).toBe(false);
    expect(fitsDiet(getFood('honey')!, 'vegan')).toBe(false);
  });

  it('applies diet rules, including Jain exclusions', () => {
    expect(fitsDiet(getFood('chicken-curry')!, 'vegetarian')).toBe(false);
    expect(fitsDiet(getFood('boiled-egg')!, 'eggetarian')).toBe(true);
    expect(fitsDiet(getFood('curd')!, 'vegan')).toBe(false);
    expect(fitsDiet(getFood('aloo-gobi')!, 'jain')).toBe(false); // potato and onion
    expect(fitsDiet(getFood('idli')!, 'jain')).toBe(true);
  });
});

describe('simulator features', () => {
  it('builds meal features from catalogue data', () => {
    const f = foodFeatures(pickCatalogueFoods([{ foodId: 'rajma', servings: 1 }, { foodId: 'rice', servings: 1 }]));
    expect(f.fodmap).toBeCloseTo(0.6 * 2 + 0.4 * 1, 2); // max 2, serving-weighted average 1
    expect(f.fibre_g).toBe(9.6);
    expect(f.portion).toBe(2);
    expect(f.lactose).toBe(0);
    expect(foodFeatures(pickCatalogueFoods([{ foodId: 'curd-rice', servings: 1 }])).lactose).toBe(1);
  });

  it('rejects unknown foods', () => {
    expect(() => pickCatalogueFoods([{ foodId: 'dragon-fruit-curry', servings: 1 }])).toThrow(/Unknown food/);
  });

  it('scores acidity with named rules', () => {
    const calm = pickCatalogueFoods([{ foodId: 'idli', servings: 1 }]);
    const harsh = pickCatalogueFoods([{ foodId: 'chana-masala', servings: 2 }, { foodId: 'masala-chai', servings: 1 }, { foodId: 'samosa', servings: 1 }]);
    const a = acidityRules(calm, foodFeatures(calm), 8, 0);
    const b = acidityRules(harsh, foodFeatures(harsh), 22, 3);
    expect(a.level).toBe('low');
    expect(b.level).toBe('elevated');
    expect(b.factors.map((x) => x.label)).toEqual(expect.arrayContaining(['Spicy food', 'Caffeine', 'Fried food', 'Late meal', 'Recent acidity']));
  });
});

describe('meal planner', () => {
  const opts = { dietType: 'vegetarian', lowFodmap: false, avoid: new Set<string>(), date: '2026-12-09', variant: 0 };

  it('is reproducible for the same date and variant, and changes with the variant', () => {
    expect(buildMealPlan(opts)).toEqual(buildMealPlan(opts));
    const ids = (p: ReturnType<typeof buildMealPlan>) => p.meals.flatMap((m) => m.foods.map((f) => f.id)).join();
    expect(ids(buildMealPlan({ ...opts, variant: 1 }))).not.toBe(ids(buildMealPlan(opts)));
  });

  it('respects diet type, low-FODMAP mode and personal triggers', () => {
    const veg = buildMealPlan(opts).meals.flatMap((m) => m.foods.map((f) => getFood(f.id)!));
    expect(veg.every((f) => fitsDiet(f, 'vegetarian'))).toBe(true);
    const low = buildMealPlan({ ...opts, lowFodmap: true }).meals.flatMap((m) => m.foods);
    expect(low.every((f) => f.fodmapLight === 'green')).toBe(true);
    for (let v = 0; v < 10; v++) {
      const plan = buildMealPlan({ ...opts, variant: v, avoid: new Set(['idli', 'sambar']) });
      expect(plan.meals.flatMap((m) => m.foods.map((f) => f.id))).not.toContain('idli');
    }
  });

  it('never repeats a food within one day and fills every slot', () => {
    const p = buildMealPlan(opts);
    const ids = p.meals.flatMap((m) => m.foods.map((f) => f.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(p.meals.every((m) => m.foods.length >= 1)).toBe(true);
  });
});

describe('body stats and water goal', () => {
  it('works out BMI with WHO and Asian bands', () => {
    const s = bodyStats({ body: { heightCm: 170, weightKg: 70 } });
    expect(s.bmi).toBe(24.2);
    expect(s.band).toBe('Normal range');
    expect(s.asianBand).toBe('Increased risk');
    expect(bodyStats({}).bmi).toBeNull();
  });

  it('suggests a bounded water goal', () => {
    expect(suggestedWaterMl({ body: { weightKg: 60, activityLevel: 'moderate' } })).toBe(2600);
    expect(suggestedWaterMl({ body: { weightKg: 200 } })).toBe(4500);
    expect(suggestedWaterMl({})).toBeNull();
  });
});

describe('reintroduction challenge verdict', () => {
  it('reads the three days correctly', () => {
    expect(challengeVerdict([{ day: 1, symptomScore: 6 }])!.verdict).toBe('not-tolerated');
    expect(challengeVerdict([{ day: 1, symptomScore: 0 }, { day: 2, symptomScore: 7 }])!.verdict).toBe('tolerated-small-amounts');
    expect(challengeVerdict([{ day: 1, symptomScore: 0 }, { day: 2, symptomScore: 1 }, { day: 3, symptomScore: 1 }])!.verdict).toBe('tolerated');
    expect(challengeVerdict([{ day: 1, symptomScore: 0 }, { day: 2, symptomScore: 1 }, { day: 3, symptomScore: 3 }])!.verdict).toBe('tolerated-small-amounts');
    expect(challengeVerdict([{ day: 1, symptomScore: 1 }])).toBeNull(); // not finished yet
  });
});
