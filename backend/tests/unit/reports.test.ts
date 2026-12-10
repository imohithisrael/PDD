import { describe, expect, it } from 'vitest';
import { buildCsv, buildPdf } from '../../src/services/reports.js';

const now = new Date('2026-12-09T10:00:00Z');
const sample: any = {
  user: { name: 'Test User', isDemo: true }, tz: 'Asia/Kolkata', from: new Date('2026-12-02T00:00:00Z'), to: now, hydrationGoalMl: 2500,
  meals: [{ mealTime: now, mealCategory: 'lunch', foodItems: [{ name: 'Curd rice, "home style"', quantity: 1, unit: 'serving' }], portionSize: 'medium', mealScore: 55, nutritionalEstimates: { kcal: 230, proteinG: 6, fibreG: 0.6 }, notes: '=HYPERLINK("x")' }],
  symptoms: [{ date: now, symptomType: 'bloating', severity: 6, durationMinutes: 60, notes: 'after lunch' }],
  water: [], sleeps: [], moods: [], stools: [], insights: [],
  scores: [{ day: '2026-12-09', score: 71, category: 'Mostly consistent', scoringVersion: 'v1.0', dataCoverage: 1, factorScores: [{ key: 'sleep', label: 'Sleep', weight: 15, points: 12, detail: 'x' }] }],
  daily: [{ day: '2026-12-09', meals: 1, symptoms: 1, severity: 6, waterMl: 1500, sleep: 7, stress: 4 }],
  summary: { meals: 1, symptoms: 1, daysWithRecords: 1, averageSleep: 7, averageStress: 4, averageWaterOnLoggedDays: 1500, averageMealScore: 55, latestGutScore: 71 },
  symptomFreq: [{ type: 'bloating', count: 1, averageSeverity: 6 }], topFoods: [{ name: 'Curd rice', count: 1 }], bristol: { 4: 2 },
  patterns: { foodAssociations: { dataSufficiency: { note: 'Limited data' }, foods: [{ label: 'Curd rice', exposures: 4, reactions: 3, reactionRate: 0.75, baselineRate: 0.1, patternStrength: 'moderate', badge: 'trigger' }] }, correlations: [] },
};

describe('CSV export', () => {
  it('quotes commas and quotes, and neutralises spreadsheet formulas', () => {
    const csv = buildCsv('meal-history', sample);
    expect(csv.split('\r\n')[0]).toBe('meal_time,category,foods,portion,eating_speed,meal_score,kcal_est,protein_g_est,fibre_g_est,notes');
    expect(csv).toContain('"Curd rice, ""home style"" x1 serving"');
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it('has a sensible layout for each report type', () => {
    expect(buildCsv('weekly', sample).split('\r\n')[1]).toBe('2026-12-09,1,1,6,1500,7,4');
    expect(buildCsv('gut-score', sample).split('\r\n')[0]).toContain('sleep_points');
    expect(buildCsv('doctor-summary', sample)).toContain('Curd rice,4,3,0.75,0.1,moderate,trigger');
  });
});

describe('PDF export', () => {
  it('renders every report type to a real PDF', async () => {
    for (const type of ['daily', 'weekly', 'monthly', 'meal-history', 'symptom-history', 'hydration-sleep', 'gut-score', 'personalised-patterns', 'doctor-summary']) {
      const pdf = await buildPdf(type, sample, now);
      expect(pdf.subarray(0, 5).toString(), type).toBe('%PDF-');
      expect(pdf.length, type).toBeGreaterThan(2000);
    }
  });
});
