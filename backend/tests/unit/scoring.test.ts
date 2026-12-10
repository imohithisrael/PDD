import { describe, expect, it } from 'vitest';
import { WEIGHTS, scoreFromInputs, type ScoreInputs } from '../../src/services/gutScore.js';
import { mealQuality, scoreMeal } from '../../src/services/mealScore.js';

const base: ScoreInputs = {
  windowDays: 7, activityDays: 6, sleepAvgHours: 7.5, sleepAvgQuality: 4, hydrationAvgMl: 2000, hydrationGoalMl: 2500,
  mealQualityAvg: 0.7, distinctFoods: 9, mealCount: 14, symptomSeveritySum: 14, stressAvg: 4, priorActivityDays: 10, priorSymptomSeveritySum: 30, priorDays: 21,
};

describe('gut score formula', () => {
  it('weights add up to 100', () => {
    expect(Object.values(WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('gives the same score for the same inputs every time', () => {
    expect(scoreFromInputs(base)).toEqual(scoreFromInputs({ ...base }));
  });

  it('matches a hand calculation', () => {
    // sleep: 7.5 h -> duration 1.0, quality 4 -> 0.75, so 0.7*1 + 0.3*0.75 = 0.925
    // hydration 2000/2500 = 0.8, meal quality 0.7, diversity 9/12 = 0.75
    // symptoms: burden 14/(7*20) = 0.1 -> 0.9, stress 1-(4-1)/9, history 1-30/420
    const expected = (0.925 * 15 + 0.8 * 15 + 0.7 * 20 + 0.75 * 10 + 0.9 * 25 + (1 - 3 / 9) * 10 + (1 - 30 / 420) * 5) / 100;
    expect(scoreFromInputs(base).score).toBe(Math.round(expected * 100));
  });

  it('moves the right way when habits change', () => {
    const good = scoreFromInputs(base).score!;
    expect(scoreFromInputs({ ...base, sleepAvgHours: 4 }).score!).toBeLessThan(good);
    expect(scoreFromInputs({ ...base, symptomSeveritySum: 120 }).score!).toBeLessThan(good);
    expect(scoreFromInputs({ ...base, stressAvg: 9 }).score!).toBeLessThan(good);
    expect(scoreFromInputs({ ...base, hydrationAvgMl: 800 }).score!).toBeLessThan(good);
  });

  it('refuses to score with too little data and says why', () => {
    const empty = scoreFromInputs({ ...base, activityDays: 1, sleepAvgHours: null, sleepAvgQuality: null, hydrationAvgMl: null, mealQualityAvg: null, mealCount: 0, distinctFoods: 0, stressAvg: null, priorActivityDays: 0 });
    expect(empty.score).toBeNull();
    expect(empty.category).toBe('Not enough data');
    expect(empty.recommendations[0]).toMatch(/Record/);
  });

  it('rescales weights when factors are missing instead of scoring them as zero', () => {
    const partial = scoreFromInputs({ ...base, sleepAvgHours: null, sleepAvgQuality: null, stressAvg: null });
    expect(partial.score).not.toBeNull();
    expect(partial.dataCoverage).toBe(0.75);
    expect(partial.factors.find((f) => f.key === 'sleep')!.value).toBeNull();
  });
});

describe('meal score', () => {
  it('scores quality from food tags', () => {
    expect(mealQuality([{ tags: ['fried'] }, { tags: ['high-fat'] }])).toBe(0);
    expect(mealQuality([{ tags: ['vegetable'] }, { tags: ['millet'] }])).toBe(1);
    expect(mealQuality([{ tags: [] }, { tags: ['fermented', 'fried'] }])).toBe(0.5);
    // meal-1.1: sugary, packaged and alcoholic items count against quality too
    expect(mealQuality([{ tags: ['added-sugar', 'carbonated'] }])).toBe(0);
    expect(mealQuality([{ tags: ['alcohol'] }])).toBe(0);
    expect(mealQuality([{ tags: ['fruit', 'processed'] }])).toBe(0.5);
  });

  it('adds up its five named parts and stays within 0 to 100', () => {
    const r = scoreMeal([{ tags: ['millet'], plants: ['finger millet'] }, { tags: ['legume', 'vegetable'], plants: ['toor dal', 'tomato', 'onion', 'drumstick'] }], { fibreG: 9, proteinG: 16 }, 'medium');
    expect(r.parts).toEqual({ quality: 40, plantVariety: 20, fibre: 20, protein: 10, portion: 10 });
    expect(r.score).toBe(100);
    const fried = scoreMeal([{ tags: ['fried', 'gluten'], plants: ['wheat'] }], { fibreG: 1, proteinG: 4 }, 'large');
    expect(fried.score).toBeLessThan(30);
    expect(fried.parts.portion).toBe(5);
  });
});
