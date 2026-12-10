import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';

export function renderWithProviders(ui: ReactNode, { route = '/' } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

export const FOODS = [
  { id: 'idli', name: 'Idli', names: { ta: 'இட்லி', hi: 'इडली' }, region: 'south', diet: 'vegetarian', category: 'fermented-batter', serving: '2 pieces (80 g)', servingG: 80, nutrition: { kcal: 116, proteinG: 4, ironMg: 0.8, fibreG: 1, calciumMg: 20, vitaminCMg: 0 }, fodmap: 0, fodmapLight: 'green', fat: 0, spice: 0, tags: ['fermented'], plants: ['rice'] },
  { id: 'curd-rice', name: 'Curd rice', names: { ta: 'தயிர் சாதம்', hi: 'दही चावल' }, region: 'south', diet: 'vegetarian', category: 'rice', serving: '1 cup (200 g)', servingG: 200, nutrition: { kcal: 230, proteinG: 6, ironMg: 0.5, fibreG: 0.6, calciumMg: 120, vitaminCMg: 0 }, fodmap: 1, fodmapLight: 'amber', fat: 1, spice: 0, tags: ['lactose'], plants: ['rice'] },
];
