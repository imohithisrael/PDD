import { View } from 'react-native';
import { PersonalBadge } from '../components/FoodChip';
import { Meter, Note, Panel, T } from '../components/ui';
import { sentence } from '../lib/format';
import { useTheme } from '../lib/theme';

const LEVEL_TONE: Record<string, 'good' | 'amber' | 'danger'> = {
  low: 'good', unlikely: 'good', settled: 'good', 'no-reaction': 'good', 'no-bloating': 'good',
  moderate: 'amber', possible: 'amber', 'mild-discomfort': 'amber',
  elevated: 'danger', likely: 'danger', 'marked-discomfort': 'danger', reaction: 'danger', bloating: 'danger',
};
export const Level = ({ v, size = 17 }: { v: string; size?: number }) => <T size={size} weight="600" tone={LEVEL_TONE[v] ?? 'ink'}>{sentence(v)}</T>;

export function SevereNote({ text }: { text?: string | null }) {
  if (!text) return null;
  return <Note tone="warn" style={{ marginBottom: 12 }}>{text}</Note>;
}

export function Sufficiency({ s }: { s: { level: string; note: string } }) {
  const tone = s.level === 'adequate' ? 'good' : s.level === 'limited' ? 'amber' : 'neutral';
  return (
    <Note tone={tone} style={{ marginBottom: 12 }}>
      <T size={14}><T size={14} weight="600">Data: {sentence(s.level)}.</T> {s.note}</T>
    </Note>
  );
}

// Shows the rule-based part and the trained-model part of one result one after the other, never blended.
export function ModelResult({ title, result }: { title: string; result: any }) {
  const { c } = useTheme();
  const rules = result.ruleBased;
  const ml = result.mlModel;
  return (
    <Panel pad={0} style={{ marginBottom: 14, overflow: 'hidden' }}>
      <T size={15} weight="600" style={{ paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderColor: c.line }}>{title}</T>
      <View style={{ padding: 14, borderBottomWidth: 1, borderColor: c.line }}>
        <T tone="muted" size={12}>Rule-based check ({rules.version})</T>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 2 }}>
          <Level v={rules.level} />
          <T tone="muted" size={13} mono>{rules.score} of {rules.maxScore} points</T>
        </View>
        {rules.factors.length ? (
          <View style={{ marginTop: 8, gap: 6 }}>
            {rules.factors.map((f: any) => (
              <View key={f.feature + f.label} style={{ flexDirection: 'row', gap: 10 }}>
                <T size={13} style={{ flex: 1 }}>{f.label} <T tone="muted" size={12}>{f.note}</T></T>
                <T tone="muted" size={13} mono>+{f.points}</T>
              </View>
            ))}
          </View>
        ) : <T tone="muted" size={13} style={{ marginTop: 6 }}>No rule added points.</T>}
      </View>
      <View style={{ padding: 14 }}>
        {ml.available ? (
          <>
            <T tone="muted" size={12}>Trained model ({ml.algorithm}, {ml.modelVersion})</T>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 2 }}>
              <Level v={ml.prediction} />
              <T tone="muted" size={13} mono>{Math.round(ml.confidence * 100)}% model confidence</T>
            </View>
            <View style={{ marginTop: 10, gap: 6 }}>
              {Object.entries(ml.classProbabilities).map(([k, p]: any) => (
                <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T size={12} style={{ width: 120 }}>{sentence(k)}</T>
                  <Meter value={p} max={1} label={`${k} ${Math.round(p * 100)}%`} />
                  <T size={12} mono style={{ width: 36, textAlign: 'right' }}>{Math.round(p * 100)}%</T>
                </View>
              ))}
            </View>
            {ml.contributions?.length > 0 && (
              <View style={{ marginTop: 10 }}>
                <T tone="muted" size={12}>What moved the model most</T>
                {ml.contributions.slice(0, 4).map((x: any) => (
                  <T key={x.feature} size={12}>{x.label}: {x.value} <T tone="muted" size={12}>({x.effect > 0 ? 'pushed toward' : 'pulled away from'} this result by {Math.abs(Math.round(x.effect * 100))} points)</T></T>
                ))}
              </View>
            )}
            <T tone="muted" size={12} style={{ marginTop: 10 }}>{ml.confidenceNote} Trained on a synthetic dataset.</T>
          </>
        ) : <T tone="muted" size={13}>Model not available: {ml.reason} The rule-based result still applies.</T>}
      </View>
    </Panel>
  );
}

// Foods eaten at least twice, with how often a symptom followed. Cards instead of a wide table.
export function FoodAssocList({ foods }: { foods: any[] }) {
  const { c } = useTheme();
  const rows = foods.filter((f) => f.exposures >= 2);
  if (!rows.length) return <T tone="muted" size={14}>No food has been eaten at least twice in this period.</T>;
  return (
    <Panel pad={0}>
      {rows.map((f, i) => (
        <View key={f.key} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderColor: c.line, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <T size={14} weight="500">{f.label}</T>
            <PersonalBadge badge={f.badge} />
          </View>
          <T tone="muted" size={13} mono>
            Eaten {f.exposures} times, followed by a symptom {f.reactions} times ({Math.round(f.reactionRate * 100)}%). Other meals {f.baselineRate == null ? '-' : `${Math.round(f.baselineRate * 100)}%`}.
            {f.medianHoursToSymptom == null ? '' : ` Typical delay ${f.medianHoursToSymptom} h.`}
          </T>
          <T size={12}>Evidence: {sentence(f.patternStrength)}</T>
        </View>
      ))}
    </Panel>
  );
}
