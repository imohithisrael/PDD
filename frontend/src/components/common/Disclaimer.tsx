import { Info } from 'lucide-react';

export const DISCLAIMER =
  'GutGenome is an educational and experimental digestive wellness tracking platform. Its calculations, recommendations and predictions are not clinically validated and must not be used to diagnose, treat or prevent medical conditions. Consult a qualified healthcare professional for medical advice.';

export function Disclaimer({ compact = false }: { compact?: boolean }) {
  return (
    <p className={`flex gap-2 text-muted ${compact ? 'text-xs' : 'rounded-md bg-sunken px-3.5 py-3 text-xs'}`}>
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{DISCLAIMER}</span>
    </p>
  );
}

// Shown on pages where the user has logged a severe symptom recently.
export function SevereNote({ text }: { text?: string | null }) {
  if (!text) return null;
  return <p className="rounded-md border border-warn/40 bg-warn/10 px-3.5 py-3 text-sm text-ink">{text}</p>;
}
