import { useMemo } from 'react';
import { useFoods } from '../../hooks/useData';
import type { Food } from '../../types';
import PUBLIC_FOODS from '../../data/public-foods.json';

// Pictures live in public/food-art and are made by scripts/food-art/build.mjs from the food catalogue.
// Foods that people add themselves get the picture for their category; one-off foods get a plain plate.
const BASE = `${import.meta.env.BASE_URL}food-art/`;
const IN_SPRITE = new Set<string>(PUBLIC_FOODS);

export function foodArtSrc(food?: Pick<Food, 'id' | 'category' | 'custom'> | null): string {
  if (!food) return `${BASE}category/other.svg`;
  if (food.custom || food.id.startsWith('my-')) return `${BASE}category/${food.category || 'other'}.svg`;
  return `${BASE}${food.id}.svg`;
}

const SIZES = { xs: 'h-6 w-6 rounded', sm: 'h-9 w-9 rounded-md', md: 'h-14 w-14 rounded-md', lg: 'h-24 w-24 rounded-lg', xl: 'h-36 w-36 rounded-lg', fill: 'aspect-square w-full rounded-lg' } as const;

interface Props {
  food?: Pick<Food, 'id' | 'category' | 'custom'> | null;
  size?: keyof typeof SIZES;
  className?: string;
  // The picture is decorative wherever the food name is printed next to it, which is everywhere today.
  alt?: string;
  // Use the combined file made for the public pages (one request for all of them).
  sprite?: boolean;
}

export function FoodImage({ food, size = 'sm', className = '', alt = '', sprite = false }: Props) {
  const src = sprite && food && IN_SPRITE.has(food.id) ? `${BASE}sprite-public.svg#${food.id}` : foodArtSrc(food);
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-plate ${SIZES[size]} ${className}`}>
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="h-full w-full object-contain"
        onError={(e) => {
          // A picture that fails to load falls back to the plain plate once, never in a loop.
          const img = e.currentTarget;
          if (!img.dataset.fallback) { img.dataset.fallback = '1'; img.src = `${BASE}category/other.svg`; }
        }}
      />
    </span>
  );
}

// For meal items, which only carry a food id: looks the food up in the shared catalogue query.
export function FoodImageById({ foodId, size = 'xs', className = '' }: { foodId?: string; size?: keyof typeof SIZES; className?: string }) {
  const foods = useFoods();
  const food = useMemo(() => (foodId ? (foods.data ?? []).find((f) => f.id === foodId) : undefined), [foods.data, foodId]);
  return <FoodImage food={food ?? (foodId && !foodId.startsWith('my-') ? { id: foodId, category: 'other' } : null)} size={size} className={className} />;
}
