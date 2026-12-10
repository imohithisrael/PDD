import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    age: { type: Number, min: 5, max: 120 },
    // Optional body details. BMI is calculated from these, never stored separately.
    body: {
      heightCm: { type: Number, min: 50, max: 250 },
      weightKg: { type: Number, min: 10, max: 400 },
      activityLevel: { type: String, enum: ['sedentary', 'light', 'moderate', 'active'] },
    },
    // Food likes and meal schedule collected during onboarding.
    preferences: {
      foodPreferences: { type: [String], default: [] },
      mealSchedule: {
        breakfast: String,
        lunch: String,
        dinner: String,
      },
      timezone: { type: String, default: 'Asia/Kolkata' },
      language: { type: String, enum: ['en', 'ta', 'hi'], default: 'en' },
    },
    dietaryProfile: {
      dietType: { type: String, enum: ['vegetarian', 'eggetarian', 'non-vegetarian', 'vegan', 'jain', 'no-preference'], default: 'no-preference' },
      restrictions: { type: [String], default: [] },
      goals: { type: [String], default: [] },
    },
    settings: {
      onboardingComplete: { type: Boolean, default: false },
    },
    isDemo: { type: Boolean, default: false }, // synthetic demo account, never a real person
    // 'shared' is the presenter's demo login; 'sandbox' is a throwaway copy made by "Try the demo".
    demoKind: { type: String, enum: ['shared', 'sandbox'] },
    demoExpiresAt: { type: Date },
    demoSeededAt: { type: Date },
    // Access tokens issued before this moment are refused (sign out everywhere, password reset).
    tokensValidAfter: { type: Date },
  },
  { timestamps: true },
);

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: mongoose.Types.ObjectId };
export const User = mongoose.model('User', userSchema);
