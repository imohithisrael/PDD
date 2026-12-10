import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FOODS, renderWithProviders } from './utils';

const apiPost = vi.fn();
const apiPut = vi.fn();
const del = vi.fn();
const rows = [{ _id: 'w1', quantityMl: 250, recordedAt: '2026-12-09T05:00:00.000Z' }, { _id: 'w2', quantityMl: 500, recordedAt: '2026-12-09T08:00:00.000Z' }];

vi.mock('../services/api', () => ({
  api: { post: (...a: any[]) => apiPost(...a), put: (...a: any[]) => apiPut(...a) },
  get: vi.fn(async (url: string) => (url === '/foods' ? FOODS : url === '/ai/food-badges' ? { badges: { 'curd-rice': { badge: 'trigger', exposures: 5, reactions: 4 } } } : [])),
  getWithMeta: vi.fn(async () => ({ data: rows, meta: { pagination: { page: 1, limit: 15, total: 2, pages: 1 } } })),
  del: (...a: any[]) => del(...a),
  errorMessage: (e: any, f = 'Something went wrong') => e?.response?.data?.message ?? f,
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { name: 'A', preferences: { language: 'ta' } } }) }));

const { MealForm, SymptomForm } = await import('../features/forms');
const { RecordTable } = await import('../features/tracker');

beforeEach(() => {
  apiPost.mockReset().mockResolvedValue({ data: { message: 'Meal recorded' } });
  del.mockReset().mockResolvedValue({ message: 'Water deleted' });
});

describe('meal logging', () => {
  it('needs at least one food', async () => {
    renderWithProviders(<MealForm close={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save meal' }));
    expect(await screen.findByText('Add at least one food')).toBeInTheDocument();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('finds a food by its Tamil name, shows the personal badge, and saves the meal', async () => {
    const close = vi.fn();
    renderWithProviders(<MealForm close={close} />);
    await userEvent.type(screen.getByLabelText('Search foods'), 'தயிர்');
    await userEvent.click(await screen.findByRole('option', { name: /Curd rice/ }));
    expect(screen.getByText('Likely trigger')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'More Curd rice' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Rushed' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save meal' }));
    await waitFor(() => expect(apiPost).toHaveBeenCalled());
    const [url, body] = apiPost.mock.calls[0];
    expect(url).toBe('/meals');
    expect(body.foodItems).toEqual([{ foodId: 'curd-rice', quantity: 1.5, unit: 'serving' }]);
    expect(body.eatingSpeed).toBe('fast');
    expect(close).toHaveBeenCalled();
  });
});

describe('symptom logging', () => {
  it('asks for a severity and warns about strong symptoms', async () => {
    renderWithProviders(<SymptomForm close={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save symptom' }));
    expect(await screen.findByText('Pick how strong it was')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: '9' }));
    expect(screen.getByText(/please see a doctor/)).toBeInTheDocument();
  });
});

describe('record tables', () => {
  it('lists records and only deletes after confirmation', async () => {
    renderWithProviders(
      <RecordTable<any> endpoint="/hydration" queryKey="hydration" label="water entries" addLabel="Add water" emptyText="none"
        renderForm={() => <p>form</p>} columns={[{ label: 'Amount', render: (w) => `${w.quantityMl} ml` }]} />,
    );
    expect(await screen.findByText('500 ml')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: /Delete this water entry/ })[0]);
    const dialog = screen.getByRole('alertdialog');
    expect(del).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(del).not.toHaveBeenCalled();
    await userEvent.click(screen.getAllByRole('button', { name: /Delete this water entry/ })[0]);
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(del).toHaveBeenCalledWith('/hydration/w1'));
  });
});
