import PDFDocument from 'pdfkit';
import { GutScore, UserInsight, UserPreference } from '../models/Intelligence.js';
import { HydrationLog, Meal, MoodLog, SleepLog, StoolLog, Symptom } from '../models/Tracking.js';
import { User } from '../models/User.js';
import { DAY_MS, dayKey, mean, round } from '../utils/dates.js';
import { tryAi } from './aiClient.js';
import { buildHistory } from './history.js';

export const REPORT_TITLES: Record<string, string> = {
  daily: 'Daily digestive wellness report',
  weekly: 'Weekly digestive wellness report',
  monthly: 'Monthly digestive wellness report',
  'meal-history': 'Meal history report',
  'symptom-history': 'Symptom history report',
  'hydration-sleep': 'Hydration and sleep report',
  'gut-score': 'Gut score report',
  'personalised-patterns': 'Personal digestive pattern report',
  'doctor-summary': 'Summary to share with a doctor',
};

const DISCLAIMER =
  'GutGenome is an educational and experimental digestive wellness tracking platform. Its calculations, recommendations and predictions are not clinically validated and must not be used to diagnose, treat or prevent medical conditions. Consult a qualified healthcare professional for medical advice.';

export function defaultRange(type: string, now = new Date()) {
  const days = type === 'daily' ? 1 : type === 'weekly' ? 7 : 30;
  return { from: new Date(now.getTime() - days * DAY_MS), to: now };
}

// Collects everything a report might need from saved records. Nothing here is made up or padded.
export async function collectReportData(userId: string, type: string, from: Date, to: Date) {
  const range = { $gte: from, $lte: to };
  const [user, prefs, meals, symptoms, water, sleeps, moods, stools, scores, insights] = await Promise.all([
    User.findById(userId).lean(),
    UserPreference.findOne({ userId }).lean(),
    Meal.find({ userId, mealTime: range }).sort({ mealTime: 1 }).lean(),
    Symptom.find({ userId, date: range }).sort({ date: 1 }).lean(),
    HydrationLog.find({ userId, recordedAt: range }).sort({ recordedAt: 1 }).lean(),
    SleepLog.find({ userId, recordedAt: range }).sort({ recordedAt: 1 }).lean(),
    MoodLog.find({ userId, recordedAt: range }).sort({ recordedAt: 1 }).lean(),
    StoolLog.find({ userId, recordedAt: range }).sort({ recordedAt: 1 }).lean(),
    GutScore.find({ userId, calculationDate: range }).sort({ calculationDate: 1 }).lean(),
    UserInsight.find({ userId, generatedAt: range }).sort({ generatedAt: -1 }).limit(6).lean(),
  ]);
  const tz = user?.preferences?.timezone ?? 'Asia/Kolkata';

  const byDay = new Map<string, any>();
  const day = (d: Date) => {
    const k = dayKey(d, tz);
    if (!byDay.has(k)) byDay.set(k, { day: k, meals: 0, symptoms: 0, severity: 0, waterMl: 0, sleep: [] as number[], stress: [] as number[] });
    return byDay.get(k);
  };
  meals.forEach((m) => day(m.mealTime).meals++);
  symptoms.forEach((s) => { const d = day(s.date); d.symptoms++; d.severity += s.severity; });
  water.forEach((w) => (day(w.recordedAt).waterMl += w.quantityMl));
  sleeps.forEach((s) => day(s.recordedAt).sleep.push(s.sleepDuration));
  moods.forEach((m) => day(m.recordedAt).stress.push(m.stressLevel));
  const daily = [...byDay.values()]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((d) => ({ ...d, sleep: d.sleep.length ? round(mean(d.sleep)!) : null, stress: d.stress.length ? round(mean(d.stress)!) : null }));

  const symptomFreq: Record<string, { count: number; severity: number }> = {};
  symptoms.forEach((s) => { const x = (symptomFreq[s.symptomType] ??= { count: 0, severity: 0 }); x.count++; x.severity += s.severity; });
  const foodFreq: Record<string, number> = {};
  meals.forEach((m) => (m.foodItems as any[]).forEach((f) => (foodFreq[f.name] = (foodFreq[f.name] ?? 0) + 1)));
  const bristol: Record<string, number> = {};
  stools.forEach((s) => (bristol[s.bristolType] = (bristol[s.bristolType] ?? 0) + 1));

  let patterns: any = null;
  if (['personalised-patterns', 'doctor-summary', 'monthly'].includes(type)) {
    const { payload } = await buildHistory(userId, Math.max(14, Math.ceil((to.getTime() - from.getTime()) / DAY_MS)), to);
    const res = await tryAi('/analyze/patterns', payload);
    patterns = res.ok ? res.data : { unavailable: res.error };
  }

  return {
    user: { name: user?.name ?? '', isDemo: Boolean(user?.isDemo) },
    tz, from, to, hydrationGoalMl: prefs?.dashboardPreferences?.hydrationGoalMl ?? 2500,
    meals, symptoms, water, sleeps, moods, stools, scores, insights, daily,
    summary: {
      meals: meals.length,
      symptoms: symptoms.length,
      daysWithRecords: daily.length,
      averageSleep: sleeps.length ? round(mean(sleeps.map((s) => s.sleepDuration))!) : null,
      averageStress: moods.length ? round(mean(moods.map((m) => m.stressLevel))!) : null,
      averageWaterOnLoggedDays: daily.some((d) => d.waterMl) ? Math.round(mean(daily.filter((d) => d.waterMl).map((d) => d.waterMl))!) : null,
      averageMealScore: meals.some((m) => m.mealScore != null) ? Math.round(mean(meals.filter((m) => m.mealScore != null).map((m) => m.mealScore!))!) : null,
      latestGutScore: scores.length ? scores[scores.length - 1].score : null,
    },
    symptomFreq: Object.entries(symptomFreq).sort((a, b) => b[1].count - a[1].count).map(([type, v]) => ({ type, count: v.count, averageSeverity: round(v.severity / v.count) })),
    topFoods: Object.entries(foodFreq).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, count]) => ({ name, count })),
    bristol,
    patterns,
  };
}

// ---------- CSV ----------
const esc = (v: unknown) => {
  if (v == null) return '';
  const s = v instanceof Date ? v.toISOString() : String(v);
  // Formula-injection guard: a cell starting with = + - @, tab or carriage return is prefixed so spreadsheets treat it as text.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const toCsv = (header: string[], rows: unknown[][]) => [header, ...rows].map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n';

export function buildCsv(type: string, d: Awaited<ReturnType<typeof collectReportData>>) {
  switch (type) {
    case 'meal-history':
      return toCsv(['meal_time', 'category', 'foods', 'portion', 'eating_speed', 'meal_score', 'kcal_est', 'protein_g_est', 'fibre_g_est', 'notes'],
        d.meals.map((m) => [m.mealTime, m.mealCategory, (m.foodItems as any[]).map((f) => `${f.name} x${f.quantity} ${f.unit}`).join('; '), m.portionSize, m.eatingSpeed, m.mealScore, m.nutritionalEstimates?.kcal, m.nutritionalEstimates?.proteinG, m.nutritionalEstimates?.fibreG, m.notes]));
    case 'symptom-history':
      return toCsv(['date', 'symptom', 'severity_1_10', 'duration_min', 'linked_meal_id', 'notes'],
        d.symptoms.map((s) => [s.date, s.symptomType, s.severity, s.durationMinutes, s.associatedMealId ? String(s.associatedMealId) : '', s.notes]));
    case 'hydration-sleep':
      return toCsv(['day', 'water_ml', 'water_goal_ml', 'sleep_hours', 'stress_1_10'], d.daily.map((x) => [x.day, x.waterMl, d.hydrationGoalMl, x.sleep, x.stress]));
    case 'gut-score':
      return toCsv(['day', 'score', 'category', 'scoring_version', 'data_coverage', ...((d.scores[0]?.factorScores as any[]) ?? []).map((f: any) => `${f.key}_points`)],
        d.scores.map((g) => [g.day, g.score, g.category, g.scoringVersion, g.dataCoverage, ...((g.factorScores as any[]) ?? []).map((f: any) => f.points)]));
    case 'personalised-patterns':
    case 'doctor-summary': {
      const foods = d.patterns?.foodAssociations?.foods ?? [];
      return toCsv(['food', 'exposures', 'followed_by_symptoms', 'reaction_rate', 'baseline_rate', 'pattern_strength', 'badge'],
        foods.map((f: any) => [f.label, f.exposures, f.reactions, f.reactionRate, f.baselineRate, f.patternStrength, f.badge]));
    }
    default:
      return toCsv(['day', 'meals', 'symptom_records', 'total_severity', 'water_ml', 'sleep_hours', 'stress_1_10'],
        d.daily.map((x) => [x.day, x.meals, x.symptoms, x.severity, x.waterMl, x.sleep, x.stress]));
  }
}

// ---------- PDF ----------
const C = { green: '#14532D', teal: '#0F766E', text: '#202A25', muted: '#64746B', line: '#D5DDD7', pale: '#EEF6F0' };

export function buildPdf(type: string, d: Awaited<ReturnType<typeof collectReportData>>, generatedAt: Date): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: REPORT_TITLES[type], Author: 'GutGenome' } });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const W = doc.page.width - 96;
    const fmt = (dt: Date) => dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: d.tz });

    // Header: a simple mark (two looping strokes) and the wordmark
    doc.save().lineWidth(2.2).strokeColor(C.green);
    doc.moveTo(48, 62).bezierCurveTo(48, 46, 66, 46, 66, 56).bezierCurveTo(66, 66, 52, 66, 52, 56).stroke();
    doc.strokeColor(C.teal).moveTo(60, 70).bezierCurveTo(74, 70, 74, 52, 62, 50).stroke();
    doc.restore();
    doc.fillColor(C.green).font('Helvetica-Bold').fontSize(16).text('GutGenome', 82, 50);
    doc.fillColor(C.muted).font('Helvetica').fontSize(9).text(`Generated ${generatedAt.toLocaleString('en-IN', { timeZone: d.tz })}`, 48, 54, { width: W, align: 'right' });
    doc.moveTo(48, 80).lineTo(48 + W, 80).strokeColor(C.line).lineWidth(1).stroke();

    doc.moveDown(2).fillColor(C.text).font('Helvetica-Bold').fontSize(18).text(REPORT_TITLES[type], 48, 96);
    doc.font('Helvetica').fontSize(10).fillColor(C.muted).text(`${d.user.name}${d.user.isDemo ? ' (synthetic demo account)' : ''}  |  ${fmt(d.from)} to ${fmt(d.to)}`);
    doc.moveDown(1);

    const heading = (t: string) => {
      if (doc.y > doc.page.height - 140) doc.addPage();
      doc.moveDown(0.6).font('Helvetica-Bold').fontSize(12).fillColor(C.green).text(t, 48);
      doc.moveDown(0.3).font('Helvetica').fontSize(10).fillColor(C.text);
    };
    const para = (t: string) => doc.font('Helvetica').fontSize(10).fillColor(C.text).text(t, 48, doc.y, { width: W });
    const table = (cols: { label: string; w: number; align?: 'left' | 'right' }[], rows: (string | number | null | undefined)[][], max = 40) => {
      const total = cols.reduce((s, c) => s + c.w, 0);
      const ws = cols.map((c) => (c.w / total) * W);
      const drawRow = (cells: string[], bold: boolean, shade: boolean) => {
        const h = Math.max(...cells.map((c, i) => doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).heightOfString(c, { width: ws[i] - 8 }))) + 8;
        if (doc.y + h > doc.page.height - 60) doc.addPage();
        const y = doc.y;
        if (shade) doc.rect(48, y, W, h).fill(C.pale);
        let x = 48;
        cells.forEach((c, i) => {
          doc.fillColor(bold ? C.green : C.text).font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).text(c, x + 4, y + 4, { width: ws[i] - 8, align: cols[i].align ?? 'left' });
          x += ws[i];
        });
        doc.y = y + h;
        doc.moveTo(48, doc.y).lineTo(48 + W, doc.y).strokeColor(C.line).lineWidth(0.5).stroke();
      };
      drawRow(cols.map((c) => c.label), true, false);
      rows.slice(0, max).forEach((r, i) => drawRow(r.map((v) => (v == null || v === '' ? '-' : String(v))), false, i % 2 === 1));
      if (rows.length > max) para(`${rows.length - max} more rows are in the CSV export.`);
      doc.moveDown(0.5);
    };
    const bars = (title: string, items: { label: string; value: number }[]) => {
      if (!items.length) return;
      const h = 110;
      if (doc.y + h + 30 > doc.page.height - 60) doc.addPage();
      doc.font('Helvetica').fontSize(9).fillColor(C.muted).text(title, 48);
      const top = doc.y + 4;
      const maxV = Math.max(...items.map((i) => i.value), 1);
      const bw = Math.min(28, (W - 10) / items.length - 4);
      items.forEach((it, i) => {
        const bh = (it.value / maxV) * (h - 24);
        const x = 52 + i * (bw + 4);
        doc.rect(x, top + (h - 24) - bh, bw, bh).fill(C.teal);
        if (items.length <= 16) doc.fillColor(C.muted).fontSize(6.5).text(it.label, x - 4, top + h - 20, { width: bw + 8, align: 'center' });
      });
      doc.moveTo(48, top + h - 24).lineTo(48 + W, top + h - 24).strokeColor(C.line).stroke();
      doc.y = top + h;
    };

    const s = d.summary;
    heading('Summary');
    table(
      [{ label: 'Measure', w: 3 }, { label: 'Value', w: 2, align: 'right' }],
      [
        ['Days with records', s.daysWithRecords], ['Meals recorded', s.meals], ['Symptom records', s.symptoms],
        ['Average sleep (h)', s.averageSleep], ['Average stress (1-10)', s.averageStress],
        ['Average water on logged days (ml)', s.averageWaterOnLoggedDays], ['Average meal score (0-100)', s.averageMealScore],
        ['Latest gut score (experimental)', s.latestGutScore],
      ],
    );

    if (['daily', 'weekly', 'monthly', 'doctor-summary'].includes(type)) {
      heading('Day by day');
      bars('Total symptom severity per day', d.daily.map((x) => ({ label: x.day.slice(5), value: x.severity })));
      table(
        [{ label: 'Day', w: 2 }, { label: 'Meals', w: 1, align: 'right' }, { label: 'Symptoms', w: 1, align: 'right' }, { label: 'Severity', w: 1, align: 'right' }, { label: 'Water ml', w: 1.3, align: 'right' }, { label: 'Sleep h', w: 1, align: 'right' }, { label: 'Stress', w: 1, align: 'right' }],
        d.daily.map((x) => [x.day, x.meals, x.symptoms, x.severity, x.waterMl || null, x.sleep, x.stress]),
        type === 'monthly' ? 31 : 14,
      );
      heading('Symptoms');
      d.symptomFreq.length
        ? table([{ label: 'Symptom', w: 3 }, { label: 'Times', w: 1, align: 'right' }, { label: 'Average severity', w: 1.5, align: 'right' }], d.symptomFreq.map((x) => [x.type, x.count, x.averageSeverity]))
        : para('No symptoms were recorded in this period.');
      if (Object.keys(d.bristol).length) {
        heading('Stool pattern (Bristol type)');
        table([{ label: 'Type', w: 1 }, { label: 'Records', w: 1, align: 'right' }], Object.entries(d.bristol).sort().map(([k, v]) => [`Type ${k}`, v]));
      }
      heading('Most eaten foods');
      d.topFoods.length ? table([{ label: 'Food', w: 3 }, { label: 'Times', w: 1, align: 'right' }], d.topFoods.map((f) => [f.name, f.count])) : para('No meals were recorded in this period.');
    }

    if (type === 'meal-history') {
      heading('Meals');
      table([{ label: 'When', w: 2 }, { label: 'Meal', w: 1.2 }, { label: 'Foods', w: 4 }, { label: 'Score', w: 0.8, align: 'right' }, { label: 'Fibre g', w: 0.9, align: 'right' }],
        d.meals.map((m) => [new Date(m.mealTime).toLocaleString('en-IN', { timeZone: d.tz, dateStyle: 'short', timeStyle: 'short' }), m.mealCategory, (m.foodItems as any[]).map((f) => f.name).join(', '), m.mealScore, m.nutritionalEstimates?.fibreG]), 60);
    }
    if (type === 'symptom-history') {
      heading('Symptoms');
      table([{ label: 'When', w: 2 }, { label: 'Symptom', w: 2 }, { label: 'Severity', w: 1, align: 'right' }, { label: 'Minutes', w: 1, align: 'right' }, { label: 'Notes', w: 3 }],
        d.symptoms.map((x) => [new Date(x.date).toLocaleString('en-IN', { timeZone: d.tz, dateStyle: 'short', timeStyle: 'short' }), x.symptomType, x.severity, x.durationMinutes, x.notes]), 60);
    }
    if (type === 'hydration-sleep') {
      heading('Water and sleep by day');
      bars(`Water per day (goal ${d.hydrationGoalMl} ml)`, d.daily.map((x) => ({ label: x.day.slice(5), value: x.waterMl })));
      table([{ label: 'Day', w: 2 }, { label: 'Water ml', w: 1, align: 'right' }, { label: 'Sleep h', w: 1, align: 'right' }, { label: 'Stress', w: 1, align: 'right' }], d.daily.map((x) => [x.day, x.waterMl || null, x.sleep, x.stress]), 40);
    }
    if (type === 'gut-score') {
      heading('Gut score history (experimental wellness indicator)');
      bars('Score per day', d.scores.filter((g) => g.score != null).map((g) => ({ label: g.day.slice(5), value: g.score! })));
      table([{ label: 'Day', w: 2 }, { label: 'Score', w: 1, align: 'right' }, { label: 'Category', w: 2 }, { label: 'Version', w: 1 }], d.scores.map((g) => [g.day, g.score, g.category, g.scoringVersion]), 40);
      const last = d.scores[d.scores.length - 1];
      if (last) {
        heading('Latest factor breakdown');
        table([{ label: 'Factor', w: 2 }, { label: 'Weight', w: 1, align: 'right' }, { label: 'Points', w: 1, align: 'right' }, { label: 'Detail', w: 4 }],
          (last.factorScores as any[]).map((f) => [f.label, f.weight, f.points, f.detail]));
      }
    }
    if (['personalised-patterns', 'doctor-summary', 'monthly'].includes(type)) {
      heading('Foods followed by symptoms (within 6 hours)');
      if (!d.patterns || d.patterns.unavailable) para('The analysis service was not available when this report was made, so this section is empty.');
      else {
        const foods = (d.patterns.foodAssociations.foods as any[]).filter((f) => f.exposures >= 3);
        para(d.patterns.foodAssociations.dataSufficiency.note);
        foods.length
          ? table([{ label: 'Food', w: 3 }, { label: 'Eaten', w: 1, align: 'right' }, { label: 'Followed by symptoms', w: 1.6, align: 'right' }, { label: 'Pattern', w: 1.3 }],
              foods.slice(0, 15).map((f) => [f.label, f.exposures, `${f.reactions} (${Math.round(f.reactionRate * 100)}%)`, f.patternStrength]))
          : para('No food was eaten at least three times in this period.');
        if (type !== 'doctor-summary') {
          heading('Gut-brain correlations');
          const cs = (d.patterns.correlations as any[]).filter((c) => c.available);
          cs.length ? cs.forEach((c) => para(`- ${c.interpretation}`)) : para('Not enough days with paired records to calculate correlations.');
        }
      }
    }
    if (d.insights.length && type !== 'doctor-summary') {
      heading('Saved insights');
      d.insights.forEach((i) => para(`- ${i.description}`));
    }
    if (type === 'doctor-summary') {
      heading('About this summary');
      para('All values are self-recorded in the GutGenome app. Food patterns are associations in the person\'s own records and are not test results.');
    }

    heading('Disclaimer');
    doc.fontSize(8.5).fillColor(C.muted).text(DISCLAIMER, 48, doc.y, { width: W });
    if (d.user.isDemo) doc.moveDown(0.3).text('This report was made from synthetic demo data, not a real person.', { width: W });
    doc.end();
  });
}
