import { Image } from 'expo-image';
import { useMemo } from 'react';
import { View } from 'react-native';
import { CATEGORY_ART, FOOD_ART } from '../data/foodArt';
import { useFoods } from '../lib/data';
import { useTheme } from '../lib/theme';
import type { Food } from '../lib/types';

// The same pictures as the website, bundled with the app as PNG files (see scripts/build-food-art.mjs).
// Foods people save themselves get the picture for their category; one-off foods get a plain plate.
export function foodArt(food?: Pick<Food, 'id' | 'category' | 'custom'> | null): number {
  if (!food) return CATEGORY_ART.other;
  if (food.custom || food.id.startsWith('my-')) return CATEGORY_ART[food.category] ?? CATEGORY_ART.other;
  return FOOD_ART[food.id] ?? CATEGORY_ART[food.category] ?? CATEGORY_ART.other;
}

export function FoodImage({ food, size = 36 }: { food?: Pick<Food, 'id' | 'category' | 'custom'> | null; size?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: Math.max(4, size / 6), backgroundColor: c.plate, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
      accessible={false} importantForAccessibility="no-hide-descendants">
      <Image source={foodArt(food)} style={{ width: size, height: size }} contentFit="contain" />
    </View>
  );
}

// For meal items, which only carry a food id: looks the food up in the shared catalogue query.
export function FoodImageById({ foodId, size = 24 }: { foodId?: string; size?: number }) {
  const foods = useFoods();
  const food = useMemo(() => (foodId ? (foods.data ?? []).find((f) => f.id === foodId) : undefined), [foods.data, foodId]);
  return <FoodImage food={food ?? (foodId && !foodId.startsWith('my-') ? { id: foodId, category: 'other' } : null)} size={size} />;
}
