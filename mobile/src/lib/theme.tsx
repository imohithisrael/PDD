import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

// The same colours as the website (frontend/src/styles/index.css), so both feel like one product.
const light = {
  primary: '#14532D',
  primaryInk: '#FFFFFF',
  secondary: '#0F766E',
  accent: '#DCFCE7',
  bg: '#F8FAF8',
  surface: '#FFFFFF',
  sunken: '#F1F5F2',
  ink: '#202A25',
  muted: '#64746B',
  line: '#E5EAE6',
  warn: '#D97706',
  danger: '#DC2626',
  good: '#16803D',
  amber: '#CA8A04',
  plate: '#F4EFE6',
};
const dark: typeof light = {
  primary: '#4ADE80',
  primaryInk: '#061E10',
  secondary: '#2DD4BF',
  accent: '#143422',
  bg: '#0C110E',
  surface: '#141B17',
  sunken: '#101613',
  ink: '#E2EAE5',
  muted: '#94A39A',
  line: '#26322B',
  warn: '#FBBF24',
  danger: '#F87171',
  good: '#4ADE80',
  amber: '#FACC15',
  plate: '#343029',
};

export type Colors = typeof light;
export type ThemeChoice = 'light' | 'dark' | 'system';

// Turns '#RRGGBB' into an rgba() string, for soft tints behind chips and banners.
export function alpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

interface ThemeState { c: Colors; dark: boolean; choice: ThemeChoice; setChoice: (t: ThemeChoice) => void }
const Ctx = createContext<ThemeState>({ c: light, dark: false, choice: 'system', setChoice: () => {} });
export const useTheme = () => useContext(Ctx);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setChoice] = useState<ThemeChoice>('system');
  const isDark = choice === 'dark' || (choice === 'system' && system === 'dark');
  const value = useMemo(() => ({ c: isDark ? dark : light, dark: isDark, choice, setChoice }), [isDark, choice]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
