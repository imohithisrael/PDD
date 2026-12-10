import { z } from 'zod';
import { CATEGORIES, DIETS, TAGS } from '../data/foods.js';
import { CRAVING_TRIGGERS, CRAVING_TYPES, STOOL_COLOURS } from '../models/Tracking.js';
import { REPORT_TYPES } from '../models/Intelligence.js';

const MAX_FUTURE_MS = 24 * 60 * 60 * 1000;

// Accepts ISO date strings only, so numbers and objects cannot sneak in as dates.
export const dateInput = z
  .string()
  .min(8)
  .pipe(z.coerce.date())
  .refine((d) => !Number.isNaN(d.getTime()), 'Not a valid date')
  .refine((d) => d.getTime() >= Date.UTC(2000, 0, 1), 'Dates before 2000 are not accepted')
  .refine((d) => d.getTime() <= Date.now() + MAX_FUTURE_MS, 'Date cannot be in the future');

const text = (max: number) => z.string().trim().max(max);

// Update schemas: every field optional and no defaults. Zod 4 fills defaults even inside .partial(),
// which would silently reset fields (tags, units, flags) that an edit did not mention.
export function forUpdate<T extends z.ZodRawShape>(schema: z.ZodObject<T>) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([k, v]) => [k, (v instanceof z.ZodDefault ? (v.unwrap() as z.ZodType) : (v as z.ZodType)).optional()]),
  );
  return z.object(shape);
}

// ---------- auth ----------
const password = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(100)
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/[0-9]/, 'Include at least one number');

export const registerSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(80),
  email: z.string().trim().toLowerCase().max(254, 'Email is too long').email('Enter a valid email'),
  password,
});
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z.string().min(1).max(100),
});
export const forgotSchema = z.object({ email: z.string().trim().toLowerCase().max(254).email() });
export const resetSchema = z.object({ token: z.string().min(20).max(200), password });

// ---------- profile ----------
export const profileSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    age: z.number().int().min(5).max(120).nullable(),
    body: z
      .object({
        heightCm: z.number().min(50).max(250).nullable(),
        weightKg: z.number().min(10).max(400).nullable(),
        activityLevel: z.enum(['sedentary', 'light', 'moderate', 'active']).nullable(),
      })
      .partial(),
    preferences: z
      .object({
        foodPreferences: z.array(text(40)).max(30),
        mealSchedule: z.object({ breakfast: text(5), lunch: text(5), dinner: text(5) }).partial(),
        timezone: text(60),
        language: z.enum(['en', 'ta', 'hi']),
      })
      .partial(),
    dietaryProfile: z
      .object({
        dietType: z.enum(['vegetarian', 'eggetarian', 'non-vegetarian', 'vegan', 'jain', 'no-preference']),
        restrictions: z.array(text(40)).max(20),
        goals: z.array(text(80)).max(10),
      })
      .partial(),
    settings: z.object({ onboardingComplete: z.boolean() }).partial(),
  })
  .partial();

export const preferencesSchema = z
  .object({
    theme: z.enum(['light', 'dark', 'system']),
    units: z.enum(['ml', 'l']),
    notificationPreferences: z.object({ mealReminders: z.boolean(), hydrationReminders: z.boolean(), weeklySummary: z.boolean() }).partial(),
    dashboardPreferences: z
      .object({
        hydrationGoalMl: z.number().int().min(500).max(8000),
        defaultRangeDays: z.union([z.literal(7), z.literal(14), z.literal(30), z.literal(90)]),
      })
      .partial(),
  })
  .partial();

export const deleteAccountSchema = z.object({ password: z.string().min(1) });

// ---------- meals ----------
const foodItem = z.object({
  foodId: z.string().max(60).optional(),
  name: text(120).optional(),
  quantity: z.number().min(0.1).max(5000),
  unit: z.enum(['serving', 'g', 'ml', 'piece', 'cup']).default('serving'),
  nutrition: z
    .object({
      kcal: z.number().min(0).max(5000),
      proteinG: z.number().min(0).max(500),
      ironMg: z.number().min(0).max(200),
      fibreG: z.number().min(0).max(200),
      calciumMg: z.number().min(0).max(5000),
      vitaminCMg: z.number().min(0).max(2000),
    })
    .partial()
    .optional(),
});

// ---------- saved foods ----------
const level = (max: number) => z.number().int().min(0).max(max);
export const customFoodCreate = z.object({
  name: text(80).pipe(z.string().min(2, 'Give the food a name')),
  category: z.enum(CATEGORIES),
  diet: z.enum(DIETS),
  serving: text(60).pipe(z.string().min(1, 'Describe one serving, for example 1 bowl (200 g)')),
  servingG: z.number().min(1).max(2000),
  nutrition: z.object({
    kcal: z.number().min(0).max(3000).default(0),
    proteinG: z.number().min(0).max(200).default(0),
    ironMg: z.number().min(0).max(100).default(0),
    fibreG: z.number().min(0).max(100).default(0),
    calciumMg: z.number().min(0).max(3000).default(0),
    vitaminCMg: z.number().min(0).max(2000).default(0),
  }),
  fodmap: level(2).default(1),
  fat: level(2).default(1),
  spice: level(3).default(0),
  tags: z.array(z.enum(TAGS)).max(12).default([]),
  plants: z.array(text(40).pipe(z.string().min(1))).max(20).default([]),
  notes: text(300).optional(),
});

export const mealCreate = z.object({
  foodItems: z.array(foodItem).min(1, 'Add at least one food').max(30),
  mealCategory: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'beverage']),
  portionSize: z.enum(['small', 'medium', 'large']).default('medium'),
  mealTime: dateInput,
  eatingSpeed: z.enum(['slow', 'normal', 'fast']).optional(),
  ingredients: z.array(text(60)).max(40).default([]),
  notes: text(500).optional(),
});

// ---------- symptoms ----------
export const SYMPTOM_TYPES = ['bloating', 'abdominal-discomfort', 'acidity', 'gas', 'constipation', 'diarrhoea', 'nausea'] as const;
export const symptomCreate = z.object({
  symptomType: z.string().trim().min(1).max(60).transform((s) => s.toLowerCase()),
  severity: z.number().int().min(1).max(10),
  date: dateInput,
  durationMinutes: z.number().int().min(0).max(7 * 24 * 60).optional(),
  associatedMealId: z.string().length(24).optional(),
  notes: text(500).optional(),
});

// ---------- hydration, sleep, mood, stool, cravings ----------
export const hydrationCreate = z.object({
  quantity: z.number().positive('Enter a quantity above zero'),
  unit: z.enum(['ml', 'l']).default('ml'),
  recordedAt: dateInput,
});

export const sleepCreate = z.object({
  sleepDuration: z.number().min(0).max(24),
  sleepQuality: z.number().int().min(1).max(5),
  bedtime: dateInput.optional(),
  wakeTime: dateInput.optional(),
  recordedAt: dateInput,
});

export const moodCreate = z.object({
  mood: z.number().int().min(1).max(5),
  stressLevel: z.number().int().min(1).max(10),
  notes: text(500).optional(),
  recordedAt: dateInput,
});

export const stoolCreate = z.object({
  bristolType: z.number().int().min(1).max(7),
  frequency: z.number().int().min(1).max(30).default(1),
  colour: z.enum(STOOL_COLOURS).optional(),
  notes: text(500).optional(),
  recordedAt: dateInput,
});

export const cravingCreate = z.object({
  craving: z.enum(CRAVING_TYPES),
  intensity: z.number().int().min(1).max(5),
  trigger: z.enum(CRAVING_TRIGGERS).optional(),
  gaveIn: z.boolean().default(false),
  notes: text(300).optional(),
  recordedAt: dateInput,
});

// ---------- intelligence ----------
export const foodReactionInput = z.object({
  foods: z
    .array(z.object({ foodId: z.string().max(60), servings: z.number().min(0.25).max(10) }))
    .min(1, 'Pick at least one food')
    .max(10),
  mealHour: z.number().int().min(0).max(23),
  eatingSpeed: z.enum(['slow', 'normal', 'fast']).default('normal'),
  save: z.boolean().default(true),
});

export const challengeCreate = z.object({ foodId: z.string().max(60) });
export const challengeDayInput = z.object({
  day: z.number().int().min(1).max(3),
  eatenAt: dateInput,
  symptomScore: z.number().int().min(0).max(10),
  notes: text(300).optional(),
});

export const reportGenerate = z
  .object({
    reportType: z.enum(REPORT_TYPES),
    format: z.enum(['pdf', 'csv']),
    from: z.string().optional(),
    to: z.string().optional(),
  })
  .strict();
