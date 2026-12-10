import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

// Shown inside the app for demo accounts, so nobody mistakes the synthetic records for real ones.
export function DemoBanner() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user?.isDemo) return null;
  const ends = user.demoExpiresAt ? new Date(user.demoExpiresAt) : null;
  const when = ends ? ends.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : '';
  return (
    <div className="border-b border-warn/30 bg-warn/10 px-4 py-2 text-sm text-ink sm:px-6" role="note" aria-label="Demo account">
      {user.demoKind === 'sandbox' ? (
        <p className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1">
          <span>This is your private demo with 90 days of synthetic records. Change anything you like; it deletes itself{when ? ` on ${when}` : ' after a day'}.</span>
          <button className="font-medium text-secondary underline-offset-2 hover:underline" onClick={async () => { await logout(); navigate('/register'); }}>Create a real account</button>
        </p>
      ) : (
        <p className="mx-auto max-w-6xl">Shared demo account with synthetic records. It is rebuilt once a day, so changes made here do not last.</p>
      )}
    </div>
  );
}
