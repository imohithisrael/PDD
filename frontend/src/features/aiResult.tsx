import { Meter } from '../components/charts/Charts';
import { sentence } from '../utils/format';

const LEVEL_TONE: Record<string, string> = {
  low: 'text-good', unlikely: 'text-good', settled: 'text-good', 'no-reaction': 'text-good', 'no-bloating': 'text-good',
  moderate: 'text-amber', possible: 'text-amber', 'mild-discomfort': 'text-amber',
  elevated: 'text-danger', likely: 'text-danger', 'marked-discomfort': 'text-danger', reaction: 'text-danger', bloating: 'text-danger',
};
export const Level = ({ v }: { v: string }) => <span className={`font-semibold ${LEVEL_TONE[v] ?? 'text-ink'}`}>{sentence(v)}</span>;

// Shows the rule-based part and the trained-model part of one result next to each other, never blended.
export function ModelResult({ title, result }: { title: string; result: any }) {
  const rules = result.ruleBased;
  const ml = result.mlModel;
  return (
    <section className="panel overflow-hidden">
      <h3 className="border-b border-line px-4 py-3 text-sm font-semibold">{title}</h3>
      <div className="grid divide-y divide-line md:grid-cols-2 md:divide-x md:divide-y-0">
        <div className="p-4">
          <p className="text-xs text-muted">Rule-based check ({rules.version})</p>
          <p className="mt-1 text-lg"><Level v={rules.level} /> <span className="num text-sm text-muted">{rules.score} of {rules.maxScore} points</span></p>
          {rules.factors.length ? (
            <ul className="mt-3 space-y-1.5 text-sm">
              {rules.factors.map((f: any) => <li key={f.feature + f.label} className="flex justify-between gap-3"><span>{f.label} <span className="text-xs text-muted">{f.note}</span></span><span className="num shrink-0 text-muted">+{f.points}</span></li>)}
            </ul>
          ) : <p className="mt-2 text-sm text-muted">No rule added points.</p>}
        </div>
        <div className="p-4">
          {ml.available ? (
            <>
              <p className="text-xs text-muted">Trained model ({ml.algorithm}, {ml.modelVersion})</p>
              <p className="mt-1 text-lg"><Level v={ml.prediction} /> <span className="num text-sm text-muted">{Math.round(ml.confidence * 100)}% model confidence</span></p>
              <ul className="mt-3 space-y-1.5">
                {Object.entries(ml.classProbabilities).map(([c, p]: any) => (
                  <li key={c} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-2 text-xs">
                    <span>{sentence(c)}</span><Meter value={p} max={1} label={`${c} ${Math.round(p * 100)}%`} /><span className="num text-right">{Math.round(p * 100)}%</span>
                  </li>
                ))}
              </ul>
              {ml.contributions?.length > 0 && (
                <div className="mt-3 text-xs">
                  <p className="text-muted">What moved the model most</p>
                  <ul className="mt-1 space-y-0.5">
                    {ml.contributions.slice(0, 4).map((c: any) => <li key={c.feature}>{c.label}: {c.value} <span className="text-muted">({c.effect > 0 ? 'pushed toward' : 'pulled away from'} this result by {Math.abs(Math.round(c.effect * 100))} points)</span></li>)}
                  </ul>
                </div>
              )}
              <p className="mt-3 text-xs text-muted">{ml.confidenceNote} Trained on a synthetic dataset.</p>
            </>
          ) : <p className="text-sm text-muted">Model not available: {ml.reason} The rule-based result still applies.</p>}
        </div>
      </div>
    </section>
  );
}

export function Sufficiency({ s }: { s: { level: string; note: string } }) {
  const tone = s.level === 'adequate' ? 'border-good/40 bg-good/10' : s.level === 'limited' ? 'border-amber/50 bg-amber/10' : 'border-line bg-sunken';
  return <p className={`rounded-md border px-3 py-2 text-sm ${tone}`}><span className="font-medium">Data: {sentence(s.level)}.</span> {s.note}</p>;
}
