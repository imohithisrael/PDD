import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from './utils';

const authState: any = { status: 'signed-out', user: null, login: vi.fn() };
vi.mock('../context/AuthContext', () => ({ useAuth: () => authState }));

const { RequireAuth } = await import('../routes/guards');
const { Login, Register } = await import('../pages/auth/AuthPages');

describe('protected routes', () => {
  it('sends a signed-out visitor to the sign-in page', () => {
    authState.status = 'signed-out';
    renderWithProviders(
      <Routes>
        <Route element={<RequireAuth />}><Route path="/app" element={<p>Secret dashboard</p>} /></Route>
        <Route path="/login" element={<p>Sign in page</p>} />
      </Routes>,
      { route: '/app' },
    );
    expect(screen.getByText('Sign in page')).toBeInTheDocument();
    expect(screen.queryByText('Secret dashboard')).not.toBeInTheDocument();
  });

  it('sends a new user to onboarding before the dashboard', () => {
    Object.assign(authState, { status: 'signed-in', user: { name: 'A', settings: { onboardingComplete: false } } });
    renderWithProviders(
      <Routes>
        <Route element={<RequireAuth />}><Route path="/app" element={<p>Dashboard</p>} /></Route>
        <Route path="/onboarding" element={<p>Onboarding page</p>} />
      </Routes>,
      { route: '/app' },
    );
    expect(screen.getByText('Onboarding page')).toBeInTheDocument();
  });

  it('shows the page to a signed-in user who finished onboarding', () => {
    Object.assign(authState, { status: 'signed-in', user: { name: 'A', settings: { onboardingComplete: true } } });
    renderWithProviders(<Routes><Route element={<RequireAuth />}><Route path="/app" element={<p>Dashboard</p>} /></Route></Routes>, { route: '/app' });
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
  });
});

describe('sign-in and registration forms', () => {
  it('validates before calling the API, then signs in', async () => {
    authState.login = vi.fn().mockResolvedValue({ name: 'Priya Kumar' });
    renderWithProviders(<Login />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter a valid email')).toBeInTheDocument();
    expect(authState.login).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'Secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(authState.login).toHaveBeenCalledWith('priya@example.com', 'Secret123'));
  });

  it('shows the API message when sign-in fails', async () => {
    authState.login = vi.fn().mockRejectedValue({ response: { data: { message: 'Email or password is incorrect' } } });
    renderWithProviders(<Login />);
    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect');
  });

  it('enforces the password rules and the terms checkbox on registration', async () => {
    authState.register = vi.fn();
    renderWithProviders(<Register />);
    await userEvent.type(screen.getByLabelText('Name'), 'Priya');
    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Use at least 8 characters')).toBeInTheDocument();
    expect(screen.getByText('Please read and accept the terms')).toBeInTheDocument();
    expect(authState.register).not.toHaveBeenCalled();
  });
});
