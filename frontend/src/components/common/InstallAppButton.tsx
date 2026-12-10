import { Download } from 'lucide-react';
import { useInstallPrompt } from '../../utils/install';

// Shown only when the browser offers installation (Chrome or Edge on a phone or laptop).
export function InstallAppButton({ className = 'btn-ghost' }: { className?: string }) {
  const { canInstall, install } = useInstallPrompt();
  if (!canInstall) return null;
  return (
    <button type="button" className={className} onClick={() => void install()}>
      <Download className="h-4 w-4" /> Install app
    </button>
  );
}
