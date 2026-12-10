import { PlayCircle } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMessage } from '../../services/api';

// Starts a private demo: the API copies 90 days of synthetic records into a new account for this
// visitor and signs it in. Nothing is shared with other visitors, and it deletes itself after a day.
export function TryDemoButton({ className = 'btn-quiet', label = 'Try the demo' }: { className?: string; label?: string }) {
  const { startDemo } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      await startDemo();
      notify('Demo ready. Everything here is synthetic data you can change freely');
      navigate('/app', { replace: true });
    } catch (e) {
      notify(errorMessage(e), 'error');
      setBusy(false);
    }
  };
  return (
    <button type="button" className={className} onClick={start} disabled={busy} aria-busy={busy}>
      <PlayCircle className="h-4 w-4" /> {busy ? 'Setting up your demo' : label}
    </button>
  );
}
