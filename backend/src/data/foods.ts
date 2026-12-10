// Food catalogue used by the meal tracker, simulator, nutrient module, meal planner and probiotic module.
//
// The foods live in data/foods.csv so that new items can be added in a spreadsheet without touching code.
// Every row is checked when the server starts and a bad row stops start-up with the line number.
//
// IMPORTANT: nutrition values and FODMAP levels are rounded estimates per one listed serving, entered by
// hand for educational use. Nutrition should be checked against IFCT 2017 (National Institute of
// Nutrition, India) before any serious use. There is little lab-tested FODMAP data for Indian dishes,
// so the FODMAP level is an estimate from the main ingredients (wheat, pulses, onion and garlic, lactose,
// high-fructose fruit). Recipes vary from home to home.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DIETS = ['vegan', 'vegetarian', 'eggetarian', 'non-vegetarian'] as const;
export const REGIONS = ['south', 'north', 'east', 'west', 'northeast', 'pan-indian', 'international'] as const;
export const CATEGORIES = [
  'fermented-batter', 'fermented-rice', 'rice', 'rice-dish', 'wheat', 'millet', 'lentil-curry', 'legume', 'vegetable', 'soup',
  'side', 'condiment', 'dairy', 'dairy-curry', 'egg', 'meat', 'fish', 'snack', 'street-food', 'sweet', 'dessert', 'bakery',
  'fast-food', 'noodles-pasta', 'breakfast-cereal', 'fruit', 'nuts', 'beverage', 'juice', 'soft-drink', 'alcohol',
] as const;
export const TAGS = [
  'fermented', 'probiotic', 'rice-lentil', 'millet', 'high-fibre', 'whole-grain', 'legume', 'vegetable', 'fruit', 'nuts', 'raw',
  'dairy', 'lactose', 'gluten', 'high-fat', 'fried', 'refined', 'spicy', 'caffeine', 'added-sugar', 'processed', 'carbonated', 'alcohol',
] as const;

export type Diet = (typeof DIETS)[number];
export type Region = (typeof REGIONS)[number];
export type Category = (typeof CATEGORIES)[number];
export type Level = 0 | 1 | 2; // low, medium, high

export interface Food {
  id: string;
  name: string;
  names: { ta: string; hi: string };
  aliases: string[];
  region: Region;
  diet: Diet;
  category: Category;
  serving: string;
  servingG: number;
  nutrition: { kcal: number; proteinG: number; ironMg: number; fibreG: number; calciumMg: number; vitaminCMg: number };
  // Characteristics that the reaction models use instead of the food name.
  fodmap: Level;
  fat: Level;
  spice: 0 | 1 | 2 | 3;
  tags: string[];
  plants: string[]; // plant ingredients, used by the weekly plant diversity counter
}

const COLUMNS = [
  'id', 'name', 'name_ta', 'name_hi', 'aliases', 'region', 'diet', 'category', 'serving', 'serving_g', 'kcal', 'protein_g',
  'iron_mg', 'fibre_g', 'calcium_mg', 'vitamin_c_mg', 'fodmap', 'fat', 'spice', 'tags', 'plants',
];

// Splits one CSV line. Handles quoted fields with commas and doubled quotes, which is all a spreadsheet export produces.
export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

const list = (v: string) => v.split(';').map((s) => s.trim()).filter(Boolean);

export function parseFoodsCsv(text: string): Food[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const header = parseCsvLine(lines[0] ?? '');
  if (header.join(',') !== COLUMNS.join(',')) throw new Error('foods.csv: unexpected header row');

  const foods: Food[] = [];
  const seen = new Set<string>();
  lines.slice(1).forEach((line, idx) => {
    if (!line.trim()) return;
    const at = `foods.csv line ${idx + 2}`;
    const cells = parseCsvLine(line);
    if (cells.length !== COLUMNS.length) throw new Error(`${at}: expected ${COLUMNS.length} columns, found ${cells.length}`);
    const row = Object.fromEntries(COLUMNS.map((c, i) => [c, cells[i]])) as Record<string, string>;

    const num = (key: string, max: number) => {
      const n = Number(row[key]);
      if (row[key] === '' || !Number.isFinite(n) || n < 0 || n > max) throw new Error(`${at}: ${key} "${row[key]}" is not a number between 0 and ${max}`);
      return n;
    };
    const oneOf = <T extends string>(key: string, allowed: readonly T[]) => {
      if (!allowed.includes(row[key] as T)) throw new Error(`${at}: ${key} "${row[key]}" is not one of ${allowed.join(', ')}`);
      return row[key] as T;
    };

    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(row.id)) throw new Error(`${at}: id "${row.id}" must be lower-case words joined by hyphens`);
    if (seen.has(row.id)) throw new Error(`${at}: duplicate id "${row.id}"`);
    seen.add(row.id);
    if (!row.name) throw new Error(`${at}: name is empty`);
    const tags = list(row.tags);
    const unknown = tags.filter((t) => !(TAGS as readonly string[]).includes(t));
    if (unknown.length) throw new Error(`${at}: unknown tag ${unknown.join(', ')}`);

    foods.push({
      id: row.id,
      name: row.name,
      names: { ta: row.name_ta, hi: row.name_hi },
      aliases: list(row.aliases).map((a) => a.toLowerCase()),
      region: oneOf('region', REGIONS),
      diet: oneOf('diet', DIETS),
      category: oneOf('category', CATEGORIES),
      serving: row.serving,
      servingG: num('serving_g', 2000),
      nutrition: {
        kcal: num('kcal', 3000),
        proteinG: num('protein_g', 200),
        ironMg: num('iron_mg', 100),
        fibreG: num('fibre_g', 100),
        calciumMg: num('calcium_mg', 3000),
        vitaminCMg: num('vitamin_c_mg', 2000),
      },
      fodmap: num('fodmap', 2) as Level,
      fat: num('fat', 2) as Level,
      spice: num('spice', 3) as 0 | 1 | 2 | 3,
      tags,
      plants: list(row.plants).map((p) => p.toLowerCase()),
    });
  });
  if (!foods.length) throw new Error('foods.csv has no rows');
  return foods;
}

function locateCsv() {
  if (process.env.FOODS_CSV) return process.env.FOODS_CSV;
  const here = dirname(fileURLToPath(import.meta.url));
  // src/data -> backend/data, and dist/src/data -> backend/data after a build.
  const candidates = [resolve(here, '../../data/foods.csv'), resolve(here, '../../../data/foods.csv')];
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error(`foods.csv not found (looked in ${candidates.join(' and ')})`);
  return found;
}

export const FOODS: Food[] = parseFoodsCsv(readFileSync(locateCsv(), 'utf8'));

const byId = new Map(FOODS.map((x) => [x.id, x]));

export const getFood = (id: string) => byId.get(id);

export const FODMAP_LIGHT = ['green', 'amber', 'red'] as const;
export const fodmapLight = (level: number) => FODMAP_LIGHT[Math.max(0, Math.min(2, Math.round(level)))];

// Lower case, hyphens and extra spaces folded, so "Masala-Dosa " matches "masala dosa".
const norm = (s: string) => s.toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();

// How well a food matches the typed text. Higher is better, 0 means no match.
export function matchScore(food: Food, rawQuery: string) {
  const q = norm(rawQuery);
  if (!q) return 1;
  const name = norm(food.name);
  const aliases = food.aliases.map(norm);
  const words = name.split(' ');
  if (name === q || aliases.includes(q) || food.names.ta === rawQuery.trim() || food.names.hi === rawQuery.trim()) return 100;
  if (name.startsWith(q)) return 80;
  if (words.some((w) => w.startsWith(q))) return 70;
  if (aliases.some((a) => a.startsWith(q))) return 65;
  if (name.includes(q)) return 50;
  if (aliases.some((a) => a.includes(q))) return 45;
  if (food.names.ta.includes(rawQuery.trim()) || food.names.hi.includes(rawQuery.trim())) return 40;
  if (norm(food.category) === q || food.tags.some((t) => norm(t) === q)) return 30;
  if (food.plants.some((p) => p.startsWith(q))) return 20;
  return 0;
}

export interface FoodSearch {
  q?: string;
  region?: string;
  diet?: string;
  category?: string;
  tag?: string;
  fodmap?: string;
}

// Filters the catalogue and ranks it: exact names and aliases first, then prefixes, then partial matches.
// Ties keep the catalogue order, which groups foods by cuisine.
export function searchFoods(opts: FoodSearch) {
  const q = opts.q?.trim() ?? '';
  return FOODS.map((x, i) => ({ x, i, score: matchScore(x, q) }))
    .filter(
      ({ x, score }) =>
        score > 0 &&
        (!opts.region || x.region === opts.region) &&
        (!opts.diet || x.diet === opts.diet) &&
        (!opts.category || x.category === opts.category) &&
        (!opts.tag || x.tags.includes(opts.tag)) &&
        (!opts.fodmap || fodmapLight(x.fodmap) === opts.fodmap),
    )
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(({ x }) => ({ ...x, fodmapLight: fodmapLight(x.fodmap) }));
}

// Nutrition for one catalogue item given how many servings were eaten.
export function scaleNutrition(food: Pick<Food, 'nutrition'>, servings: number) {
  const n = food.nutrition;
  const r = (v: number) => Math.round(v * servings * 10) / 10;
  return { kcal: r(n.kcal), proteinG: r(n.proteinG), ironMg: r(n.ironMg), fibreG: r(n.fibreG), calciumMg: r(n.calciumMg), vitaminCMg: r(n.vitaminCMg), isEstimate: true };
}

// Which foods suit a diet type. Jain diets also skip onion, garlic, root vegetables, honey and alcohol.
const JAIN_EXCLUDED_PLANTS = [
  'onion', 'garlic', 'potato', 'carrot', 'black carrot', 'ginger', 'shallot', 'beetroot', 'radish', 'sweet potato', 'yam',
  'tapioca', 'colocasia', 'spring onion', 'mushroom',
];
export function fitsDiet(food: Pick<Food, 'id' | 'diet' | 'plants' | 'tags'>, dietType: string | undefined) {
  switch (dietType) {
    case 'vegan':
      return food.diet === 'vegan';
    case 'vegetarian':
      return food.diet === 'vegan' || food.diet === 'vegetarian';
    case 'eggetarian':
      return food.diet !== 'non-vegetarian';
    case 'jain':
      return (
        (food.diet === 'vegan' || food.diet === 'vegetarian') &&
        food.id !== 'honey' &&
        !food.tags.includes('alcohol') &&
        !food.plants.some((p) => JAIN_EXCLUDED_PLANTS.includes(p))
      );
    default:
      return true;
  }
}

// Category groups used by the food guide filter.
export const CATEGORY_GROUPS: Record<string, Category[]> = {
  Meals: ['fermented-batter', 'fermented-rice', 'rice', 'rice-dish', 'wheat', 'millet', 'noodles-pasta', 'breakfast-cereal'],
  'Curries and sides': ['lentil-curry', 'legume', 'vegetable', 'soup', 'side', 'dairy-curry', 'condiment'],
  'Egg, meat and fish': ['egg', 'meat', 'fish'],
  Snacks: ['snack', 'street-food', 'bakery', 'fast-food', 'nuts'],
  Sweets: ['sweet', 'dessert'],
  'Fruit and dairy': ['fruit', 'dairy'],
  Drinks: ['beverage', 'juice', 'soft-drink', 'alcohol'],
};
