import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { CravingLog, HydrationLog, Meal, MoodLog, SleepLog, StoolLog, Symptom } from '../models/Tracking.js';
import { CATEGORY_GROUPS, CATEGORIES, type Food, getFood, scaleNutrition, searchFoods, fodmapLight } from '../data/foods.js';
import { CustomFood } from '../models/CustomFood.js';
import { catalogueFinder, customToFood, lookupFoods } from '../services/customFoods.js';
import { scheduleGutScoreRefresh } from '../services/gutScore.js';
import { scoreMeal } from '../services/mealScore.js';
import { ApiError, asyncHandler, ok } from '../utils/http.js';
import { makeCrud, type Crud } from '../utils/crud.js';
import { parseObjectId } from '../utils/objectId.js';
import { forUpdate, customFoodCreate, cravingCreate, hydrationCreate, mealCreate, moodCreate, sleepCreate, stoolCreate, symptomCreate } from '../validators/index.js';

function mount(router: Router, path: string, c: Crud) {
  router.get(path, c.list);
  router.post(path, c.create);
  router.get(`${path}/:id`, c.getOne);
  router.put(`${path}/:id`, c.update);
  router.delete(`${path}/:id`, c.remove);
}

const NUTRIENT_KEYS = ['kcal', 'proteinG', 'ironMg', 'fibreG', 'calciumMg', 'vitaminCMg'] as const;

// Looks each food up in the catalogue (or the user's saved foods) so nutrition and tags come from one
// trusted place. Foods typed in without an id keep whatever nutrition the user entered and are marked
// as estimates.
export async function resolveFoodItems(items: any[], userId: string) {
  return buildFoodItems(items, await lookupFoods(userId, items.filter((it) => it.foodId).map((it) => it.foodId)));
}
export const resolveCatalogueItems = (items: any[]) => buildFoodItems(items, catalogueFinder);

function buildFoodItems(items: any[], find: (id: string) => Food) {
  return items.map((it) => {
    if (it.foodId) {
      const food = find(it.foodId);
      // Nutrition is per serving. Grams and ml are converted using the serving weight.
      const servings = it.unit === 'g' || it.unit === 'ml' ? it.quantity / food.servingG : it.quantity;
      return {
        foodId: food.id, name: food.name, quantity: it.quantity, unit: it.unit, servings: Math.round(servings * 100) / 100,
        tags: food.tags, plants: food.plants, fodmap: food.fodmap, fat: food.fat, spice: food.spice,
        nutrition: scaleNutrition(food, servings),
      };
    }
    if (!it.name) throw new ApiError(400, 'VALIDATION_ERROR', 'Custom foods need a name');
    return { name: it.name, quantity: it.quantity, unit: it.unit, tags: [], plants: [], nutrition: { ...(it.nutrition ?? {}), isEstimate: true } };
  });
}

export function sumNutrition(items: any[]) {
  const total: Record<string, number> = {};
  for (const k of NUTRIENT_KEYS) total[k] = Math.round(items.reduce((s, it) => s + (it.nutrition?.[k] ?? 0), 0) * 10) / 10;
  return total;
}

export function trackingRoutes() {
  const r = Router();
  // Only these paths need a login. A blanket r.use here would also catch unknown routes under /api/v1.
  r.use(['/foods', '/my-foods', '/meals', '/symptoms', '/hydration', '/wellness', '/stool', '/cravings'], requireAuth);

  r.get('/foods', asyncHandler(async (req, res) => {
    const { q, region, diet, category, tag, fodmap, limit } = req.query as Record<string, string | undefined>;
    const results = searchFoods({ q: q?.slice(0, 80), region, diet, category, tag, fodmap });
    const n = Number(limit);
    ok(res, 'Foods loaded', Number.isInteger(n) && n > 0 ? results.slice(0, Math.min(n, 500)) : results);
  }));

  r.get('/foods/categories', (_req, res) => {
    ok(res, 'Food categories loaded', { categories: CATEGORIES, groups: CATEGORY_GROUPS });
  });

  r.get('/foods/:id', asyncHandler(async (req, res) => {
    const food = getFood(req.params.id);
    if (!food) throw new ApiError(404, 'NOT_FOUND', 'Food not found');
    ok(res, 'Food loaded', { ...food, fodmapLight: fodmapLight(food.fodmap) });
  }));

  const meals = makeCrud({
    model: Meal, label: 'Meal', createSchema: mealCreate, updateSchema: forUpdate(mealCreate), dateField: 'mealTime',
    filterFields: ['mealCategory'], searchField: 'foodItems.name',
    prepare: async (data, userId, existing) => {
      if (!data.foodItems && !data.portionSize) return data;
      const foodItems = data.foodItems ? await resolveFoodItems(data.foodItems, userId) : existing.foodItems;
      const nutritionalEstimates = sumNutrition(foodItems);
      const portion = data.portionSize ?? existing?.portionSize ?? 'medium';
      const { score } = scoreMeal(foodItems, nutritionalEstimates, portion);
      return { ...data, foodItems, nutritionalEstimates, mealScore: score };
    },
    afterWrite: scheduleGutScoreRefresh,
    // A deleted meal should not leave symptoms pointing at nothing.
    afterDelete: async (id, userId) => {
      await Symptom.updateMany({ userId, associatedMealId: id }, { $unset: { associatedMealId: 1 } });
    },
  });
  const myFoods = makeCrud({
    model: CustomFood, label: 'Saved food', createSchema: customFoodCreate, updateSchema: forUpdate(customFoodCreate),
    dateField: 'createdAt', filterFields: ['category'], searchField: 'name',
    prepare: async (data, userId, existing) => {
      if (data.plants) data.plants = data.plants.map((p: string) => p.toLowerCase());
      const name = data.name ?? existing?.name;
      const clash = await CustomFood.findOne({ userId, name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), _id: { $ne: existing?._id } }).lean();
      if (clash) throw new ApiError(409, 'CONFLICT', `You already saved a food called "${clash.name}"`);
      return data;
    },
  });
  // Saved foods in the same shape as catalogue foods, ready to merge into search.
  r.get('/my-foods/as-catalogue', asyncHandler(async (req, res) => {
    const docs = await CustomFood.find({ userId: req.userId }).sort({ name: 1 }).limit(500).lean();
    ok(res, 'Saved foods loaded', docs.map((d) => ({ ...customToFood(d), fodmapLight: fodmapLight(d.fodmap) })));
  }));
  mount(r, '/my-foods', myFoods);
  mount(r, '/meals', meals);

  const symptoms = makeCrud({
    model: Symptom, label: 'Symptom', createSchema: symptomCreate, updateSchema: forUpdate(symptomCreate), dateField: 'date',
    filterFields: ['symptomType'], searchField: 'symptomType',
    prepare: async (data, userId) => {
      if (data.associatedMealId) {
        const owned = await Meal.exists({ _id: parseObjectId(data.associatedMealId, 'meal id'), userId });
        if (!owned) throw new ApiError(400, 'VALIDATION_ERROR', 'The linked meal was not found');
      }
      return data;
    },
    afterWrite: scheduleGutScoreRefresh,
  });
  mount(r, '/symptoms', symptoms);

  const hydration = makeCrud({
    model: HydrationLog, label: 'Water', createSchema: hydrationCreate, updateSchema: forUpdate(hydrationCreate), dateField: 'recordedAt',
    prepare: (data, _u, existing) => {
      if (data.quantity === undefined && data.unit === undefined) return data;
      const quantity = data.quantity ?? existing.quantity;
      const unit = data.unit ?? existing.unit;
      const quantityMl = Math.round(unit === 'l' ? quantity * 1000 : quantity);
      if (quantityMl < 1 || quantityMl > 5000) throw new ApiError(400, 'VALIDATION_ERROR', 'A single entry must be between 1 ml and 5 litres');
      return { ...data, quantity, unit, quantityMl };
    },
    afterWrite: scheduleGutScoreRefresh,
  });
  mount(r, '/hydration', hydration);

  const sleep = makeCrud({ model: SleepLog, label: 'Sleep', createSchema: sleepCreate, updateSchema: forUpdate(sleepCreate), dateField: 'recordedAt', afterWrite: scheduleGutScoreRefresh });
  const mood = makeCrud({ model: MoodLog, label: 'Mood', createSchema: moodCreate, updateSchema: forUpdate(moodCreate), dateField: 'recordedAt', afterWrite: scheduleGutScoreRefresh });
  mount(r, '/wellness/sleep', sleep);
  mount(r, '/wellness/mood', mood);

  const stool = makeCrud({
    model: StoolLog, label: 'Stool', createSchema: stoolCreate, updateSchema: forUpdate(stoolCreate), dateField: 'recordedAt', filterFields: ['bristolType', 'colour'],
  });
  mount(r, '/stool', stool);

  const cravings = makeCrud({
    model: CravingLog, label: 'Craving', createSchema: cravingCreate, updateSchema: forUpdate(cravingCreate), dateField: 'recordedAt', filterFields: ['craving', 'trigger'],
  });
  mount(r, '/cravings', cravings);

  return r;
}
