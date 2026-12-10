import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FoodImage, foodArtSrc } from '../components/common/FoodImage';

describe('food pictures', () => {
  it('points catalogue foods at their own picture and saved foods at their category', () => {
    expect(foodArtSrc({ id: 'idli', category: 'fermented-batter' })).toMatch(/food-art\/idli\.svg$/);
    expect(foodArtSrc({ id: 'my-64b000000000000000000000', category: 'sweet', custom: true })).toMatch(/food-art\/category\/sweet\.svg$/);
    expect(foodArtSrc(null)).toMatch(/food-art\/category\/other\.svg$/);
  });

  it('uses the combined file on public pages, and is decorative', () => {
    const { container } = render(<FoodImage sprite food={{ id: 'idli', category: 'other' }} />);
    const img = container.querySelector('img')!;
    expect(img.getAttribute('src')).toMatch(/sprite-public\.svg#idli$/);
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('loading')).toBe('lazy');
  });

  it('falls back to the plain plate once when a picture fails', () => {
    const { container } = render(<FoodImage food={{ id: 'no-such-food', category: 'other' }} />);
    const img = container.querySelector('img')!;
    img.dispatchEvent(new Event('error'));
    expect(img.getAttribute('src')).toMatch(/category\/other\.svg$/);
    img.dispatchEvent(new Event('error'));
    expect(img.getAttribute('src')).toMatch(/category\/other\.svg$/);
  });
});
