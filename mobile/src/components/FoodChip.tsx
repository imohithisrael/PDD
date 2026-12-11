import { Text, View } from 'react-native';
import { alpha, useTheme } from '../lib/theme';
import type { Badge, FodmapLight } from '../lib/types';
import { FoodImageById } from './FoodImage';

const LIGHT_LABEL: Record<FodmapLight, string> = { green: 'Low estimated FODMAP', amber: 'Medium estimated FODMAP', red: 'High estimated FODMAP' };

// Three dots, one lit. The label is read out by screen readers, so colour is not the only signal.
export function FodmapDots({ light }: { light: FodmapLight }) {
  const { c } = useTheme();
  const col = { green: c.good, amber: c.amber, red: c.danger };
  return (
    <View accessible accessibilityLabel={LIGHT_LABEL[light]} style={{ flexDirection: 'row', gap: 3 }}>
      {(['green', 'amber', 'red'] as FodmapLight[]).map((l) => (
        <View key={l} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: l === light ? col[l] : c.line }} />
      ))}
    </View>
  );
}

export const fodmapFromLevel = (n?: number): FodmapLight => (n == null ? 'green' : n >= 1.5 ? 'red' : n >= 0.5 ? 'amber' : 'green');
export const LIGHT_TEXT: Record<FodmapLight, string> = { green: 'Low FODMAP (est.)', amber: 'Medium FODMAP (est.)', red: 'High FODMAP (est.)' };

const BADGE: Record<Badge, { text: string; tone: 'good' | 'amber' | 'danger' | 'muted' }> = {
  safe: { text: 'Safe for you', tone: 'good' },
  watch: { text: 'Watch', tone: 'amber' },
  trigger: { text: 'Likely trigger', tone: 'danger' },
  'not-enough-data': { text: 'Not enough data', tone: 'muted' },
};
export const BADGE_HELP: Record<Badge, string> = {
  safe: 'Eaten at least 3 times with few or no symptoms afterwards',
  watch: 'Some symptoms followed this food. Not enough to call it a trigger',
  trigger: 'Symptoms followed this food much more often than your other meals',
  'not-enough-data': 'Eat and log it a few more times to get a personal verdict',
};

export function PersonalBadge({ badge }: { badge?: Badge | null }) {
  const { c } = useTheme();
  if (!badge) return null;
  const b = BADGE[badge];
  const col = c[b.tone];
  return (
    <View accessible accessibilityLabel={`${b.text}. ${BADGE_HELP[badge]}`} style={{ borderWidth: 1, borderColor: alpha(col, 0.45), backgroundColor: alpha(col, 0.1), borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1, alignSelf: 'flex-start' }}>
      <Text style={{ color: b.tone === 'amber' ? c.ink : col, fontSize: 11, fontWeight: '600' }}>{b.text}</Text>
    </View>
  );
}

export function FoodChip({ name, light, badge, sub, foodId, picture = true }: { name: string; light?: FodmapLight; badge?: Badge | null; sub?: string; foodId?: string; picture?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: 6, paddingVertical: 3, paddingLeft: picture ? 3 : 8, paddingRight: 8 }}>
      {picture && <FoodImageById foodId={foodId} size={22} />}
      {light && <FodmapDots light={light} />}
      <Text style={{ color: c.ink, fontSize: 13 }}>{name}</Text>
      {sub ? <Text style={{ color: c.muted, fontSize: 12 }}>{sub}</Text> : null}
      {badge && badge !== 'not-enough-data' ? <PersonalBadge badge={badge} /> : null}
    </View>
  );
}
