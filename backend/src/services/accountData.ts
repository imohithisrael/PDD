import mongoose from 'mongoose';
import { PasswordReset, RefreshToken } from '../models/AuthTokens.js';
import { CustomFood } from '../models/CustomFood.js';
import { Challenge, GutScore, Prediction, Report, UserInsight, UserPreference } from '../models/Intelligence.js';
import { CravingLog, HydrationLog, Meal, MoodLog, SleepLog, StoolLog, Symptom } from '../models/Tracking.js';
import { User } from '../models/User.js';
import { forgetSession } from './sessionGuard.js';

// Every collection that holds records belonging to one user.
export const OWNED_MODELS = [CustomFood, Meal, Symptom, HydrationLog, SleepLog, MoodLog, StoolLog, CravingLog, GutScore, Prediction, UserInsight, Report, Challenge, UserPreference, RefreshToken, PasswordReset];

export async function deleteUserRecords(userId: string | mongoose.Types.ObjectId) {
  const id = new mongoose.Types.ObjectId(String(userId));
  await Promise.all(OWNED_MODELS.map((m: any) => m.deleteMany({ userId: id })));
}

// Removes the account and everything it owns, and makes its access tokens stop working at once.
export async function deleteAccountCompletely(userId: string | mongoose.Types.ObjectId) {
  await deleteUserRecords(userId);
  await User.deleteOne({ _id: userId });
  forgetSession(String(userId));
}
