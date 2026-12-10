import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';

// Shown while the browser reports no connection. Saves made meanwhile wait and are sent when it returns,
// because React Query pauses requests while offline.
export function OfflineBanner() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  if (online) return null;
  return (
    <div role="status" className="flex items-center gap-2 border-b border-warn/40 bg-warn/10 px-4 py-2 text-sm text-ink sm:px-6">
      <WifiOff className="h-4 w-4 shrink-0" />
      You are offline. Anything you save now will be sent when the connection comes back.
    </div>
  );
}
