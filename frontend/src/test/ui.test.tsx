import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ChartFrame } from '../components/charts/Charts';
import { FodmapLightDots, PersonalBadge, fodmapFromLevel } from '../components/common/FoodChip';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { BRISTOL } from '../utils/format';

describe('food chips', () => {
  it('describe the FODMAP light and badge in words, not only colour', () => {
    render(<><FodmapLightDots light="red" /><PersonalBadge badge="safe" /></>);
    expect(screen.getByText('High estimated FODMAP')).toBeInTheDocument();
    expect(screen.getByText('Safe for you')).toBeInTheDocument();
    expect(fodmapFromLevel(2)).toBe('red');
    expect(fodmapFromLevel(1)).toBe('amber');
    expect(fodmapFromLevel(0)).toBe('green');
  });
});

describe('theme', () => {
  it('switches the dark class on the page and remembers the choice', async () => {
    function Switch() {
      const { setTheme, isDark } = useTheme();
      return <><button onClick={() => setTheme('dark')}>Dark</button><button onClick={() => setTheme('light')}>Light</button><span>{isDark ? 'is dark' : 'is light'}</span></>;
    }
    render(<ThemeProvider><Switch /></ThemeProvider>);
    await userEvent.click(screen.getByText('Dark'));
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('gg-theme')).toBe('dark');
    await userEvent.click(screen.getByText('Light'));
    expect(document.documentElement).not.toHaveClass('dark');
  });
});

describe('charts', () => {
  it('offer the same numbers as a table', async () => {
    render(<ThemeProvider><ChartFrame title="Water" summary="Water per day" rows={[{ day: '2026-12-08', ml: 1800 }]} columns={[{ key: 'day', label: 'Day' }, { key: 'ml', label: 'ml' }]}><div>chart</div></ChartFrame></ThemeProvider>);
    expect(screen.getByText('Water per day')).toBeInTheDocument(); // screen-reader summary
    await userEvent.click(screen.getByRole('button', { name: 'Show as table' }));
    expect(screen.getByRole('cell', { name: '1800' })).toBeInTheDocument();
  });
});

describe('Bristol chart data', () => {
  it('has all seven types in order', () => {
    expect(BRISTOL.map((b) => b.type)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
