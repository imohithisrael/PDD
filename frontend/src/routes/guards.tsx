import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { LoadingBlock } from '../components/common/States';
import { useAuth } from '../context/AuthContext';

// Protected pages never render for a signed-out visitor. They are sent to sign in and brought back after.
export function RequireAuth() {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <div className="mx-auto max-w-md p-10"><LoadingBlock label="Checking your session" /></div>;
  if (status === 'signed-out') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user && !user.settings?.onboardingComplete && location.pathname.startsWith('/app')) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}

export function GuestOnly() {
  const { status } = useAuth();
  const location = useLocation() as { state?: { from?: string } };
  if (status === 'loading') return null;
  // Signing in flips the status before the sign-in page can navigate, so this redirect must honour the
  // page the visitor originally asked for, or it wins the race and sends them to the overview.
  if (status === 'signed-in') return <Navigate to={location.state?.from ?? '/app'} replace />;
  return <Outlet />;
}
