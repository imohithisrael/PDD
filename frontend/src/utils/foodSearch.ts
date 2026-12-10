import type { Food } from '../types';

// Same ranking as the server (backend/src/data/foods.ts), so the picker and the food guide agree.
const norm = (s: string) => s.toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();

export function matchScore(food: Food, rawQuery: string) {
  const q = norm(rawQuery);
  const raw = rawQuery.trim();
  if (!q) return 1;
  const name = norm(food.name);
  const aliases = (food.aliases ?? []).map(norm);
  if (name === q || aliases.includes(q) || food.names.ta === raw || food.names.hi === raw) return 100;
  if (name.startsWith(q)) return 80;
  if (name.split(' ').some((w) => w.startsWith(q))) return 70;
  if (aliases.some((a) => a.startsWith(q))) return 65;
  if (name.includes(q)) return 50;
  if (aliases.some((a) => a.includes(q))) return 45;
  if ((food.names.ta && food.names.ta.includes(raw)) || (food.names.hi && food.names.hi.includes(raw))) return 40;
  if (norm(food.category) === q || food.tags.some((t) => norm(t) === q)) return 30;
  if (food.plants.some((p) => p.startsWith(q))) return 20;
  return 0;
}

// Ranks foods for a query. Saved foods win ties, because people usually search for their own dishes.
export function rankFoods(foods: Food[], query: string, keep: (f: Food) => boolean = () => true) {
  return foods
    .map((f, i) => ({ f, i, s: matchScore(f, query) + (f.custom ? 5 : 0) }))
    .filter(({ f, s }) => s > (f.custom ? 5 : 0) && keep(f))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map(({ f }) => f);
}

export const CATEGORY_LABELS: Record<string, string> = {
  'fermented-batter': 'Idli, dosa and batters',
  'fermented-rice': 'Fermented rice',
  rice: 'Rice',
  'rice-dish': 'Rice dishes and biryani',
  wheat: 'Rotis and breads',
  millet: 'Millets',
  'lentil-curry': 'Dal and sambar',
  legume: 'Beans and chana',
  vegetable: 'Vegetables',
  soup: 'Soups and rasam',
  side: 'Chutneys and sides',
  condiment: 'Pickles, sauces and sweeteners',
  dairy: 'Dairy',
  'dairy-curry': 'Paneer and dairy curries',
  egg: 'Egg',
  meat: 'Meat',
  fish: 'Fish and seafood',
  snack: 'Snacks',
  'street-food': 'Street food and chaat',
  sweet: 'Indian sweets',
  dessert: 'Desserts and ice cream',
  bakery: 'Bakery and biscuits',
  'fast-food': 'Fast food',
  'noodles-pasta': 'Noodles and pasta',
  'breakfast-cereal': 'Breakfast cereals',
  fruit: 'Fruit',
  nuts: 'Nuts, seeds and dry fruit',
  beverage: 'Tea, coffee and milk drinks',
  juice: 'Juices and coolers',
  'soft-drink': 'Soft drinks',
  alcohol: 'Alcohol',
};

export const CATEGORY_GROUPS: Record<string, string[]> = {
  Meals: ['fermented-batter', 'fermented-rice', 'rice', 'rice-dish', 'wheat', 'millet', 'noodles-pasta', 'breakfast-cereal'],
  'Curries and sides': ['lentil-curry', 'legume', 'vegetable', 'soup', 'side', 'dairy-curry', 'condiment'],
  'Egg, meat and fish': ['egg', 'meat', 'fish'],
  Snacks: ['snack', 'street-food', 'bakery', 'fast-food', 'nuts'],
  Sweets: ['sweet', 'dessert'],
  'Fruit and dairy': ['fruit', 'dairy'],
  Drinks: ['beverage', 'juice', 'soft-drink', 'alcohol'],
};

export const REGION_LABELS: Record<string, string> = {
  south: 'South Indian',
  north: 'North Indian',
  east: 'East Indian',
  west: 'West Indian',
  northeast: 'Northeast Indian',
  'pan-indian': 'Across India',
  international: 'International',
};

export const TAG_OPTIONS = [
  'fermented', 'probiotic', 'high-fibre', 'whole-grain', 'millet', 'legume', 'vegetable', 'fruit', 'dairy', 'lactose', 'gluten',
  'high-fat', 'fried', 'refined', 'spicy', 'caffeine', 'added-sugar', 'processed', 'carbonated', 'alcohol',
];
