import { isValidObjectId } from 'mongoose';
import { getFood, type Food } from '../data/foods.js';
import { CustomFood } from '../models/CustomFood.js';
import { ApiError } from '../utils/http.js';

// Saved foods are referenced as "my-<id>" so they can never clash with a catalogue id.
export const MY_FOOD_PREFIX = 'my-';
export const isMyFoodId = (id: string) => id.startsWith(MY_FOOD_PREFIX);

export function customToFood(doc: any): Food & { custom: true } {
  return {
    id: `${MY_FOOD_PREFIX}${doc._id}`,
    name: doc.name,
    names: { ta: '', hi: '' },
    aliases: [],
    region: 'pan-indian',
    diet: doc.diet,
    category: doc.category,
    serving: doc.serving,
    servingG: doc.servingG,
    nutrition: {
      kcal: doc.nutrition?.kcal ?? 0,
      proteinG: doc.nutrition?.proteinG ?? 0,
      ironMg: doc.nutrition?.ironMg ?? 0,
      fibreG: doc.nutrition?.fibreG ?? 0,
      calciumMg: doc.nutrition?.calciumMg ?? 0,
      vitaminCMg: doc.nutrition?.vitaminCMg ?? 0,
    },
    fodmap: doc.fodmap,
    fat: doc.fat,
    spice: doc.spice,
    tags: doc.tags ?? [],
    plants: doc.plants ?? [],
    custom: true,
  };
}

// Looks up a list of food ids for one user: catalogue ids from the CSV, "my-" ids from their saved foods.
// Another user's saved food is reported as unknown, the same as an id that does not exist.
export async function lookupFoods(userId: string, ids: string[]) {
  const mine = [...new Set(ids.filter(isMyFoodId).map((id) => id.slice(MY_FOOD_PREFIX.length)))];
  const bad = mine.find((id) => !isValidObjectId(id));
  if (bad) throw new ApiError(400, 'VALIDATION_ERROR', `Unknown food id "${MY_FOOD_PREFIX}${bad}"`);
  const docs = mine.length ? await CustomFood.find({ _id: { $in: mine }, userId }).lean() : [];
  const found = new Map<string, Food>(docs.map((d) => [`${MY_FOOD_PREFIX}${d._id}`, customToFood(d)]));
  return (id: string) => {
    const food = isMyFoodId(id) ? found.get(id) : getFood(id);
    if (!food) throw new ApiError(400, 'VALIDATION_ERROR', `Unknown food id "${id}"`);
    return food;
  };
}

// Catalogue-only lookup for code that runs without a user, such as the demo seed and unit tests.
export function catalogueFinder(id: string) {
  const food = getFood(id);
  if (!food) throw new ApiError(400, 'VALIDATION_ERROR', `Unknown food id "${id}"`);
  return food;
}
