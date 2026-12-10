export interface User {
  id: string;
  name: string;
  email: string;
  age?: number;
  isDemo?: boolean;
  demoKind?: 'shared' | 'sandbox' | null;
  demoExpiresAt?: string | null;
  body?: { heightCm?: number; weightKg?: number; activityLevel?: 'sedentary' | 'light' | 'moderate' | 'active' };
  preferences?: { foodPreferences?: string[]; mealSchedule?: { breakfast?: string; lunch?: string; dinner?: string }; timezone?: string; language?: 'en' | 'ta' | 'hi' };
  dietaryProfile?: { dietType?: string; restrictions?: string[]; goals?: string[] };
  settings?: { onboardingComplete?: boolean };
}

export interface Preferences {
  theme: 'light' | 'dark' | 'system';
  units: 'ml' | 'l';
  notificationPreferences: { mealReminders: boolean; hydrationReminders: boolean; weeklySummary: boolean };
  dashboardPreferences: { hydrationGoalMl: number; defaultRangeDays: number };
}

export type FodmapLight = 'green' | 'amber' | 'red';
export type Badge = 'safe' | 'watch' | 'trigger' | 'not-enough-data';

export interface Food {
  id: string;
  name: string;
  names: { ta: string; hi: string };
  aliases?: string[];
  custom?: boolean; // a food the user saved themselves
  region: string;
  diet: string;
  category: string;
  serving: string;
  servingG: number;
  nutrition: { kcal: number; proteinG: number; ironMg: number; fibreG: number; calciumMg: number; vitaminCMg: number };
  fodmap: 0 | 1 | 2;
  fodmapLight: FodmapLight;
  fat: number;
  spice: number;
  tags: string[];
  plants: string[];
}

export interface MealFood {
  foodId?: string;
  name: string;
  quantity: number;
  unit: string;
  servings?: number;
  tags: string[];
  fodmap?: number;
  nutrition?: Record<string, number>;
}

export interface Meal {
  _id: string;
  mealCategory: 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'beverage';
  mealTime: string;
  portionSize: 'small' | 'medium' | 'large';
  eatingSpeed?: 'slow' | 'normal' | 'fast';
  foodItems: MealFood[];
  nutritionalEstimates?: Record<string, number>;
  mealScore?: number;
  notes?: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface CustomFood {
  _id: string;
  name: string;
  category: string;
  diet: string;
  serving: string;
  servingG: number;
  nutrition: Food['nutrition'];
  fodmap: 0 | 1 | 2;
  fat: 0 | 1 | 2;
  spice: 0 | 1 | 2 | 3;
  tags: string[];
  plants: string[];
  notes?: string;
  createdAt: string;
}
