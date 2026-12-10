import { describe, expect, it } from 'vitest';
import type { Food } from '../types';
import { CATEGORY_GROUPS, CATEGORY_LABELS, matchScore, rankFoods } from '../utils/foodSearch';

const food = (id: string, name: string, extra: Partial<Food> = {}): Food => ({
  id, name, names: { ta: '', hi: '' }, aliases: [], region: 'south', diet: 'vegan', category: 'snack', serving: '1', servingG: 100,
  nutrition: { kcal: 1, proteinG: 0, ironMg: 0, fibreG: 0, calciumMg: 0, vitaminCMg: 0 }, fodmap: 0, fat: 0, spice: 0, tags: [], plants: [], fodmapLight: 'green',
  ...extra,
} as Food);

const list = [
  food('masala-dosa', 'Masala dosa', { category: 'fermented-batter' }),
  food('plain-dosa', 'Plain dosa', { category: 'fermented-batter' }),
  food('dosa-chutney', 'Coconut chutney', { aliases: ['dosa chutney'] }),
  food('masala-chai', 'Masala chai', { aliases: ['tea', 'chai'], category: 'beverage', names: { ta: 'மசாலா டீ', hi: 'मसाला चाय' } }),
  food('cola', 'Cola', { aliases: ['coke'], category: 'soft-drink' }),
];

describe('food search ranking', () => {
  it('puts exact names and aliases first, then prefixes, then partial matches', () => {
    expect(rankFoods(list, 'tea')[0].id).toBe('masala-chai');
    expect(rankFoods(list, 'coke').map((f) => f.id)).toEqual(['cola']);
    expect(rankFoods(list, 'dosa').map((f) => f.id)).toEqual(['masala-dosa', 'plain-dosa', 'dosa-chutney']);
    expect(rankFoods(list, 'Masala-Dosa')[0].id).toBe('masala-dosa');
    expect(rankFoods(list, 'मसाला चाय')[0].id).toBe('masala-chai');
    expect(rankFoods(list, 'xyz')).toHaveLength(0);
  });

  it('lists saved foods ahead of catalogue foods with the same score', () => {
    const mine = food('my-1', 'Masala dosa', { custom: true });
    expect(rankFoods([...list, mine], 'masala dosa')[0].id).toBe('my-1');
  });

  it('applies extra filters and keeps every category in exactly one group', () => {
    expect(rankFoods(list, '', (f) => f.category === 'soft-drink').map((f) => f.id)).toEqual(['cola']);
    expect(matchScore(list[0], '')).toBe(1);
    const grouped = Object.values(CATEGORY_GROUPS).flat();
    expect(new Set(grouped).size).toBe(grouped.length);
    expect([...grouped].sort()).toEqual(Object.keys(CATEGORY_LABELS).sort());
  });
});
