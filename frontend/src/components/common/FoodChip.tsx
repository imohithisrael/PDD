import type { Badge, FodmapLight } from '../../types';
import { FoodImageById } from './FoodImage';

const LIGHT: Record<FodmapLight, { cls: string; label: string }> = {
  green: { cls: 'bg-good', label: 'Low estimated FODMAP' },
  amber: { cls: 'bg-amber', label: 'Medium estimated FODMAP' },
  red: { cls: 'bg-danger', label: 'High estimated FODMAP' },
};

// Three dots, one lit. Readable without colour too, because the label is in the title and screen-reader text.
export function FodmapLightDots({ light }: { light: FodmapLight }) {
  const order: FodmapLight[] = ['green', 'amber', 'red'];
  return (
    <span className="inline-flex items-center gap-[3px]" title={LIGHT[light].label}>
      {order.map((l) => (
        <span key={l} className={`h-1.5 w-1.5 rounded-full ${l === light ? LIGHT[l].cls : 'bg-line'}`} />
      ))}
      <span className="sr-only">{LIGHT[light].label}</span>
    </span>
  );
}

export const fodmapFromLevel = (n?: number): FodmapLight => (n == null ? 'green' : n >= 1.5 ? 'red' : n >= 0.5 ? 'amber' : 'green');

const BADGE: Record<Badge, { text: string; cls: string; help: string }> = {
  safe: { text: 'Safe for you', cls: 'border-good/40 bg-good/10 text-good', help: 'Eaten at least 3 times with few or no symptoms afterwards' },
  watch: { text: 'Watch', cls: 'border-amber/50 bg-amber/10 text-ink', help: 'Some symptoms followed this food. Not enough to call it a trigger' },
  trigger: { text: 'Likely trigger', cls: 'border-danger/40 bg-danger/10 text-danger', help: 'Symptoms followed this food much more often than your other meals' },
  'not-enough-data': { text: 'Not enough data', cls: 'border-line bg-sunken text-muted', help: 'Eat and log it a few more times to get a personal verdict' },
};

export function PersonalBadge({ badge, small = false }: { badge?: Badge | null; small?: boolean }) {
  if (!badge) return null;
  const b = BADGE[badge];
  return (
    <span title={b.help} className={`inline-flex items-center rounded border ${small ? 'px-1.5 py-0 text-[11px]' : 'px-2 py-0.5 text-xs'} font-medium ${b.cls}`}>
      {b.text}
    </span>
  );
}

export function FoodChip({ name, light, badge, sub, foodId, picture = false }: { name: string; light?: FodmapLight; badge?: Badge | null; sub?: string; foodId?: string; picture?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 rounded border border-line bg-surface py-1 text-sm ${picture ? 'pl-1 pr-2' : 'px-2'}`}>
      {picture && <FoodImageById foodId={foodId} />}
      {light && <FodmapLightDots light={light} />}
      <span className="text-ink">{name}</span>
      {sub && <span className="text-xs text-muted">{sub}</span>}
      {badge && badge !== 'not-enough-data' && <PersonalBadge badge={badge} small />}
    </span>
  );
}
