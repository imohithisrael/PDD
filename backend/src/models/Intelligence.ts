import mongoose, { Schema } from 'mongoose';

const userRef = { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true };

const gutScoreSchema = new Schema(
  {
    userId: userRef,
    score: { type: Number, min: 0, max: 100 }, // null when there is not enough data
    category: String,
    factorScores: { type: Schema.Types.Mixed, required: true },
    inputs: { type: Schema.Types.Mixed },
    scoringVersion: { type: String, required: true },
    windowDays: { type: Number, required: true },
    dataCoverage: { type: Number, min: 0, max: 1 },
    recommendations: { type: [String], default: [] },
    calculationDate: { type: Date, required: true },
    day: { type: String, required: true }, // local calendar day, one snapshot per day per scoring version
  },
  { timestamps: true },
);
gutScoreSchema.index({ userId: 1, calculationDate: -1 });
gutScoreSchema.index({ userId: 1, day: 1, scoringVersion: 1 }, { unique: true });

const predictionSchema = new Schema(
  {
    userId: userRef,
    predictionType: { type: String, required: true, index: true },
    inputSnapshot: { type: Schema.Types.Mixed, required: true },
    output: { type: Schema.Types.Mixed, required: true },
    contributingFactors: { type: [Schema.Types.Mixed], default: [] },
    modelVersion: { type: String, required: true },
    method: { type: String, enum: ['rule-based', 'ml-model', 'statistical', 'combined'], required: true },
    generatedAt: { type: Date, required: true },
  },
  { timestamps: true },
);
predictionSchema.index({ userId: 1, generatedAt: -1 });

const insightSchema = new Schema(
  {
    userId: userRef,
    insightType: { type: String, required: true },
    description: { type: String, required: true },
    evidence: { type: Schema.Types.Mixed },
    observationPeriod: { from: Date, to: Date },
    generatedAt: { type: Date, required: true },
  },
  { timestamps: true },
);
insightSchema.index({ userId: 1, generatedAt: -1 });

export const REPORT_TYPES = ['daily', 'weekly', 'monthly', 'meal-history', 'symptom-history', 'hydration-sleep', 'gut-score', 'personalised-patterns', 'doctor-summary'] as const;

const reportSchema = new Schema(
  {
    userId: userRef,
    reportType: { type: String, required: true, enum: REPORT_TYPES },
    format: { type: String, enum: ['pdf', 'csv'], required: true },
    dateRange: { from: { type: Date, required: true }, to: { type: Date, required: true } },
    generatedAt: { type: Date, required: true },
    metadata: { type: Schema.Types.Mixed },
    // The file is rebuilt from saved records on download, so reports never go stale or bloat the database.
  },
  { timestamps: true },
);
reportSchema.index({ userId: 1, generatedAt: -1 });

const preferencesSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    theme: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
    units: { type: String, enum: ['ml', 'l'], default: 'ml' },
    notificationPreferences: {
      mealReminders: { type: Boolean, default: false },
      hydrationReminders: { type: Boolean, default: false },
      weeklySummary: { type: Boolean, default: true },
    },
    dashboardPreferences: {
      hydrationGoalMl: { type: Number, default: 2500, min: 500, max: 8000 },
      defaultRangeDays: { type: Number, enum: [7, 14, 30, 90], default: 7 },
    },
  },
  { timestamps: true },
);

// Reintroduction challenge: the user eats a small, then medium, then larger serving of one food over
// three days and records how they felt. Based on the reintroduction step of the low-FODMAP approach.
const challengeDaySchema = new Schema(
  {
    day: { type: Number, min: 1, max: 3, required: true },
    servings: { type: Number, required: true },
    eatenAt: Date,
    symptomScore: { type: Number, min: 0, max: 10 }, // 0 = felt fine
    notes: { type: String, maxlength: 300 },
  },
  { _id: false },
);
const challengeSchema = new Schema(
  {
    userId: userRef,
    foodId: { type: String, required: true },
    foodName: { type: String, required: true },
    status: { type: String, enum: ['active', 'completed', 'stopped'], default: 'active' },
    startDate: { type: Date, required: true },
    days: { type: [challengeDaySchema], default: [] },
    verdict: { type: String, enum: ['tolerated', 'tolerated-small-amounts', 'not-tolerated'] },
    verdictNote: String,
    completedAt: Date,
  },
  { timestamps: true },
);
challengeSchema.index({ userId: 1, createdAt: -1 });

export const GutScore = mongoose.model('GutScore', gutScoreSchema);
export const Prediction = mongoose.model('Prediction', predictionSchema);
export const UserInsight = mongoose.model('UserInsight', insightSchema);
export const Report = mongoose.model('Report', reportSchema);
export const UserPreference = mongoose.model('UserPreference', preferencesSchema);
export const Challenge = mongoose.model('Challenge', challengeSchema);
