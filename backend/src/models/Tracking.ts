import mongoose, { Schema } from 'mongoose';

const userRef = { type: Schema.Types.ObjectId, ref: 'User', required: true };

const foodItemSchema = new Schema(
  {
    foodId: String, // id from the food catalogue, empty for custom foods
    name: { type: String, required: true, trim: true, maxlength: 120 },
    quantity: { type: Number, required: true, min: 0.1, max: 5000 },
    unit: { type: String, enum: ['serving', 'g', 'ml', 'piece', 'cup'], default: 'serving' },
    servings: { type: Number }, // quantity converted to catalogue servings
    tags: { type: [String], default: [] }, // copied from the catalogue so history survives catalogue edits
    plants: { type: [String], default: [] },
    fodmap: { type: Number, min: 0, max: 2 },
    fat: { type: Number, min: 0, max: 2 },
    spice: { type: Number, min: 0, max: 3 },
    nutrition: {
      kcal: Number,
      proteinG: Number,
      ironMg: Number,
      fibreG: Number,
      calciumMg: Number,
      vitaminCMg: Number,
      isEstimate: { type: Boolean, default: true },
    },
  },
  { _id: false },
);

const mealSchema = new Schema(
  {
    userId: userRef,
    foodItems: { type: [foodItemSchema], validate: [(v: unknown[]) => v.length > 0, 'A meal needs at least one food'] },
    mealCategory: { type: String, enum: ['breakfast', 'lunch', 'dinner', 'snack', 'beverage'], required: true },
    portionSize: { type: String, enum: ['small', 'medium', 'large'], default: 'medium' },
    mealTime: { type: Date, required: true },
    eatingSpeed: { type: String, enum: ['slow', 'normal', 'fast'] },
    ingredients: { type: [String], default: [] },
    nutritionalEstimates: {
      kcal: Number,
      proteinG: Number,
      ironMg: Number,
      fibreG: Number,
      calciumMg: Number,
      vitaminCMg: Number,
    },
    mealScore: { type: Number, min: 0, max: 100 }, // see services/mealScore.ts
    notes: { type: String, maxlength: 500 },
  },
  { timestamps: true },
);
mealSchema.index({ userId: 1, mealTime: -1 });

const symptomSchema = new Schema(
  {
    userId: userRef,
    symptomType: { type: String, required: true, trim: true, maxlength: 60 },
    severity: { type: Number, required: true, min: 1, max: 10 },
    date: { type: Date, required: true },
    durationMinutes: { type: Number, min: 0, max: 7 * 24 * 60 },
    associatedMealId: { type: Schema.Types.ObjectId, ref: 'Meal' },
    notes: { type: String, maxlength: 500 },
  },
  { timestamps: true },
);
symptomSchema.index({ userId: 1, date: -1 });

const hydrationSchema = new Schema(
  {
    userId: userRef,
    quantity: { type: Number, required: true, min: 0.001 },
    unit: { type: String, enum: ['ml', 'l'], default: 'ml' },
    quantityMl: { type: Number, required: true, min: 1, max: 5000 }, // normalised so totals are simple sums
    recordedAt: { type: Date, required: true },
  },
  { timestamps: true },
);
hydrationSchema.index({ userId: 1, recordedAt: -1 });

const sleepSchema = new Schema(
  {
    userId: userRef,
    sleepDuration: { type: Number, required: true, min: 0, max: 24 }, // hours
    sleepQuality: { type: Number, required: true, min: 1, max: 5 },
    bedtime: Date,
    wakeTime: Date,
    recordedAt: { type: Date, required: true }, // the morning the sleep is attributed to
  },
  { timestamps: true },
);
sleepSchema.index({ userId: 1, recordedAt: -1 });

const moodSchema = new Schema(
  {
    userId: userRef,
    mood: { type: Number, required: true, min: 1, max: 5 }, // 1 very low, 5 very good
    stressLevel: { type: Number, required: true, min: 1, max: 10 },
    notes: { type: String, maxlength: 500 },
    recordedAt: { type: Date, required: true },
  },
  { timestamps: true },
);
moodSchema.index({ userId: 1, recordedAt: -1 });

export const STOOL_COLOURS = ['brown', 'light-brown', 'dark-brown', 'yellow', 'green', 'pale', 'black', 'red'] as const;

const stoolSchema = new Schema(
  {
    userId: userRef,
    bristolType: { type: Number, required: true, min: 1, max: 7 },
    frequency: { type: Number, default: 1, min: 1, max: 30 },
    colour: { type: String, enum: STOOL_COLOURS },
    notes: { type: String, maxlength: 500 },
    recordedAt: { type: Date, required: true },
  },
  { timestamps: true },
);
stoolSchema.index({ userId: 1, recordedAt: -1 });

export const CRAVING_TYPES = ['sweet', 'salty', 'spicy', 'fried', 'caffeine', 'dairy', 'other'] as const;
export const CRAVING_TRIGGERS = ['hunger', 'stress', 'boredom', 'tiredness', 'habit', 'social', 'other'] as const;

// A plain log of cravings. GutGenome only shows patterns in these records; it does not link them to gut bacteria.
const cravingSchema = new Schema(
  {
    userId: userRef,
    craving: { type: String, enum: CRAVING_TYPES, required: true },
    intensity: { type: Number, min: 1, max: 5, required: true },
    trigger: { type: String, enum: CRAVING_TRIGGERS },
    gaveIn: { type: Boolean, default: false },
    notes: { type: String, maxlength: 300 },
    recordedAt: { type: Date, required: true },
  },
  { timestamps: true },
);
cravingSchema.index({ userId: 1, recordedAt: -1 });

export const Meal = mongoose.model('Meal', mealSchema);
export const Symptom = mongoose.model('Symptom', symptomSchema);
export const HydrationLog = mongoose.model('HydrationLog', hydrationSchema);
export const SleepLog = mongoose.model('SleepLog', sleepSchema);
export const MoodLog = mongoose.model('MoodLog', moodSchema);
export const StoolLog = mongoose.model('StoolLog', stoolSchema);
export const CravingLog = mongoose.model('CravingLog', cravingSchema);
