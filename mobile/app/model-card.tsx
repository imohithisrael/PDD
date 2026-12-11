import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';
import { ChartCard, HBars } from '../src/components/charts';
import { Bullets, Disclaimer, KV, Panel, QueryState, Row, Screen, Section, T } from '../src/components/ui';
import { get } from '../src/lib/api';
import { sentence } from '../src/lib/format';
import { alpha, useTheme } from '../src/lib/theme';

const pct = (v?: number) => (v == null ? '-' : `${(v * 100).toFixed(1)}%`);
const words = (k: string) => sentence(k.replace(/([A-Z])/g, ' $1').toLowerCase());

function ModelBlock({ m }: { m: any }) {
  const { c } = useTheme();
  const met = m.metrics;
  const imp = m.featureImportance.map((f: any) => ({ label: f.label, value: Math.round(f.importance * 1000) / 10 }));
  const metrics: [string, string][] = [['Accuracy', 'accuracy'], ['Precision (macro)', 'precision_macro'], ['Recall (macro)', 'recall_macro'], ['F1 (macro)', 'f1_macro']];
  return (
    <Section title={m.title} description={`${m.algorithm}, version ${m.version}. Trained ${new Date(m.trainedAt).toLocaleDateString('en-IN')}, scikit-learn ${m.environment.sklearn}.`}>
      <T size={14} style={{ marginBottom: 10 }}>Dataset: {m.dataset.rows} synthetic rows ({m.dataset.train} train, {m.dataset.test} test, stratified split, seed {m.split.seed}). Labels: {Object.entries(m.dataset.labelCounts).map(([k, v]) => `${k} ${v}`).join(', ')}.</T>
      <Panel pad={12} style={{ marginBottom: 12 }}>
        <KV label="On the held-out test set" value={<T tone="muted" size={12}>Model / Rules / Always "{met.baselines.majority_class.predicts}"</T>} />
        {metrics.map(([l, k]) => <KV key={k} label={l} value={`${pct(met[k])} / ${pct(met.baselines.rule_layer[k])} / ${pct(met.baselines.majority_class[k])}`} />)}
        <KV label="ROC-AUC" value={`${met.roc_auc.toFixed(3)} / - / 0.500`} />
        <KV label="5-fold cross-validation F1" value={`${pct(met.cv_f1_macro.mean)} ± ${pct(met.cv_f1_macro.std)}`} last />
      </Panel>
      <T size={14} weight="600" style={{ marginBottom: 6 }}>Confusion matrix (rows actual, columns predicted)</T>
      <View style={{ marginBottom: 12 }}>
        <Row gap={0}>
          <View style={{ width: 96 }} />
          {met.confusion_matrix.labels.map((l: string) => <T key={l} tone="muted" size={10} style={{ flex: 1, textAlign: 'center' }}>{sentence(l)}</T>)}
        </Row>
        {met.confusion_matrix.matrix.map((row: number[], i: number) => (
          <Row key={i} gap={0}>
            <T tone="muted" size={10} style={{ width: 96 }}>{sentence(met.confusion_matrix.labels[i])}</T>
            {row.map((v, j) => (
              <View key={j} style={{ flex: 1, borderWidth: 1, borderColor: c.line, paddingVertical: 6, backgroundColor: i === j ? alpha(c.good, 0.15) : 'transparent' }}>
                <T size={13} mono weight={i === j ? '700' : '400'} style={{ textAlign: 'center' }}>{v}</T>
              </View>
            ))}
          </Row>
        ))}
      </View>
      <ChartCard title="Feature importance" summary={imp.map((f: any) => `${f.label} ${f.value}%`).join(', ')}><HBars rows={imp} unit="%" /></ChartCard>
      <Bullets items={m.limitations} />
    </Section>
  );
}

export default function ModelCard() {
  const q = useQuery({ queryKey: ['model-card'], queryFn: () => get('/ai/model-card') });
  return (
    <Screen title="Model card" intro="How every score and prediction in GutGenome is made, what it was tested on, and where it falls short.">
      <QueryState query={q}>
        {(d: any) => (
          <>
            <Section title="Gut score" description={d.gutScore.summary} style={{ marginTop: 0 }}>
              <Panel pad={12}>{Object.entries(d.gutScore.weights).map(([k, v]: any, i, all) => <KV key={k} label={words(k)} value={`${v} points`} last={i === all.length - 1} />)}</Panel>
              <T tone="muted" size={12} style={{ marginTop: 6 }}>Version {d.gutScore.version}, last {d.gutScore.windowDays} days. The same records and version always give the same score.</T>
            </Section>
            <Section title="Meal score"><T size={14}>Version {d.mealScore.version}. Points: {Object.entries(d.mealScore.parts).map(([k, v]) => `${words(k)} ${v}`).join(', ')}.</T></Section>
            <Section title="Rules and statistics"><T size={14}>Rule sets: {d.ruleLayers.join(', ')}. {d.statistics}</T></Section>
            {d.aiServiceAvailable && d.models
              ? Object.values(d.models).map((m: any) => (m.version ? <ModelBlock key={m.modelId} m={m} /> : null))
              : <T tone="muted" size={14} style={{ marginTop: 16 }}>The AI service is not reachable, so model details cannot be shown right now.</T>}
            <T size={14} style={{ marginTop: 20 }}>Why the scores are moderate: each synthetic person in the training data has a hidden personal sensitivity that the models cannot see. That mirrors real life, and it is the reason GutGenome also builds personal food badges from your own records.</T>
            <Disclaimer />
          </>
        )}
      </QueryState>
    </Screen>
  );
}
