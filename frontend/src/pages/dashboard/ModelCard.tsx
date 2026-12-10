import { useQuery } from '@tanstack/react-query';
import { BarsChart, ChartFrame } from '../../components/charts/Charts';
import { Disclaimer } from '../../components/common/Disclaimer';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { QueryState } from '../../components/common/States';
import { get } from '../../services/api';
import { sentence } from '../../utils/format';

const pct = (v?: number) => (v == null ? '-' : `${(v * 100).toFixed(1)}%`);

function ModelBlock({ m }: { m: any }) {
  const met = m.metrics;
  const imp = m.featureImportance.map((f: any) => ({ name: f.label, value: Math.round(f.importance * 1000) / 10 }));
  return (
    <section className="mb-10 border-t border-line pt-6">
      <h2 className="text-lg font-semibold">{m.title}</h2>
      <p className="text-sm text-muted">{m.algorithm}, version {m.version}. Trained {new Date(m.trainedAt).toLocaleDateString('en-IN')}, scikit-learn {m.environment.sklearn}.</p>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <p className="text-sm">Dataset: {m.dataset.rows} synthetic rows ({m.dataset.train} train, {m.dataset.test} test, stratified split, seed {m.split.seed}). Labels: {Object.entries(m.dataset.labelCounts).map(([k, v]) => `${k} ${v}`).join(', ')}.</p>
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="py-2 font-medium">On the held-out test set</th><th className="py-2 text-right font-medium">Model</th><th className="py-2 text-right font-medium">Rules only</th><th className="py-2 text-right font-medium">Always guess "{met.baselines.majority_class.predicts}"</th></tr></thead>
            <tbody className="num">
              {[['Accuracy', 'accuracy'], ['Precision (macro)', 'precision_macro'], ['Recall (macro)', 'recall_macro'], ['F1 (macro)', 'f1_macro']].map(([l, k]) => (
                <tr key={k} className="border-b border-line/60"><td className="py-2 font-sans">{l}</td><td className="py-2 text-right font-semibold">{pct(met[k])}</td><td className="py-2 text-right">{pct(met.baselines.rule_layer[k])}</td><td className="py-2 text-right">{pct(met.baselines.majority_class[k])}</td></tr>
              ))}
              <tr className="border-b border-line/60"><td className="py-2 font-sans">ROC-AUC</td><td className="py-2 text-right font-semibold">{met.roc_auc.toFixed(3)}</td><td className="py-2 text-right">-</td><td className="py-2 text-right">0.500</td></tr>
              <tr><td className="py-2 font-sans">5-fold cross-validation F1</td><td className="py-2 text-right">{pct(met.cv_f1_macro.mean)} ± {pct(met.cv_f1_macro.std)}</td><td /><td /></tr>
            </tbody>
          </table>
          <div>
            <p className="mb-1 text-sm font-medium">Confusion matrix (rows actual, columns predicted)</p>
            <table className="text-sm">
              <thead><tr><th /><>{met.confusion_matrix.labels.map((l: string) => <th key={l} className="px-2 py-1 text-xs font-medium text-muted">{sentence(l)}</th>)}</></tr></thead>
              <tbody className="num">{met.confusion_matrix.matrix.map((row: number[], i: number) => <tr key={i}><th className="pr-3 text-left text-xs font-medium text-muted">{sentence(met.confusion_matrix.labels[i])}</th>{row.map((v, j) => <td key={j} className={`border border-line px-3 py-1.5 text-center ${i === j ? 'bg-accent font-semibold' : ''}`}>{v}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </div>
        <ChartFrame title="Feature importance" summary={imp.map((f: any) => `${f.name} ${f.value}%`).join(', ')} height={Math.max(220, imp.length * 32)} rows={imp} columns={[{ key: 'name', label: 'Feature' }, { key: 'value', label: 'Importance %' }]}>
          <BarsChart data={imp} x="name" layout="vertical" labelWidth={230} bars={[{ key: 'value', label: 'Importance (%)' }]} />
        </ChartFrame>
      </div>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-muted">{m.limitations.map((l: string) => <li key={l}>{l}</li>)}</ul>
    </section>
  );
}

export default function ModelCard() {
  const q = useQuery({ queryKey: ['model-card'], queryFn: () => get('/ai/model-card') });
  return (
    <>
      <PageHeader title="Model card" description="How every score and prediction in GutGenome is made, what it was tested on, and where it falls short." />
      <QueryState query={q}>
        {(d: any) => (
          <>
            <Section title="Gut score" description={d.gutScore.summary}>
              <table className="w-full max-w-md text-sm">
                <tbody className="num">{Object.entries(d.gutScore.weights).map(([k, v]: any) => <tr key={k} className="border-b border-line/60"><td className="py-1.5 font-sans">{sentence(k.replace(/([A-Z])/g, ' $1').toLowerCase())}</td><td className="py-1.5 text-right">{v} points</td></tr>)}</tbody>
              </table>
              <p className="mt-2 text-xs text-muted">Version {d.gutScore.version}, last {d.gutScore.windowDays} days. The same records and version always give the same score.</p>
            </Section>
            <Section title="Meal score" description={`Version ${d.mealScore.version}. Points: ${Object.entries(d.mealScore.parts).map(([k, v]) => `${sentence(k.replace(/([A-Z])/g, ' $1').toLowerCase())} ${v}`).join(', ')}.`}><span /></Section>
            <Section title="Rules and statistics" description={`Rule sets: ${d.ruleLayers.join(', ')}. ${d.statistics}`}><span /></Section>
            {d.aiServiceAvailable && d.models ? Object.values(d.models).map((m: any) => (m.version ? <ModelBlock key={m.modelId} m={m} /> : null)) : <p className="text-sm text-muted">The AI service is not reachable, so model details cannot be shown right now.</p>}
            <p className="mb-6 max-w-prose text-sm">Why the scores are moderate: each synthetic person in the training data has a hidden personal sensitivity that the models cannot see. That mirrors real life, and it is the reason GutGenome also builds personal food badges from your own records.</p>
            <Disclaimer />
          </>
        )}
      </QueryState>
    </>
  );
}
