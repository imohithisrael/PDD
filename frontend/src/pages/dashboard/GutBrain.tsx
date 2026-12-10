import { useMutation } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChartFrame, ScatterPlot } from '../../components/charts/Charts';
import { Disclaimer } from '../../components/common/Disclaimer';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { useToast } from '../../context/ToastContext';
import { useRefreshAfterChange } from '../../hooks/useData';
import { errorMessage, post } from '../../services/api';
import { sentence } from '../../utils/format';

// Paced breathing: breathe in for 4 seconds, hold for 4, breathe out for 6. Slow breathing is a common
// relaxation exercise; it is offered here as a short break, not as treatment.
const PHASES = [{ label: 'Breathe in', secs: 4, scale: 1 }, { label: 'Hold', secs: 4, scale: 1 }, { label: 'Breathe out', secs: 6, scale: 0.55 }];

const CYCLE = PHASES.reduce((s, p) => s + p.secs, 0);
const ROUNDS = 8;

// One counter (seconds since start) drives everything: which phase, how long is left, which round.
function phaseAt(t: number) {
  let r = t % CYCLE;
  for (let i = 0; i < PHASES.length; i++) {
    if (r < PHASES[i].secs) return { index: i, left: PHASES[i].secs - r };
    r -= PHASES[i].secs;
  }
  return { index: 0, left: PHASES[0].secs };
}

function Breathing() {
  const [running, setRunning] = useState(false);
  const [t, setT] = useState(0);
  const reduce = useReducedMotion();
  const round = Math.floor(t / CYCLE);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setT((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  useEffect(() => { if (round >= ROUNDS) setRunning(false); }, [round]);
  const { index, left } = phaseAt(t);
  const p = PHASES[index];
  const finished = round >= ROUNDS;
  return (
    <div className="panel flex flex-col items-center gap-4 p-6 sm:flex-row sm:items-center sm:gap-8">
      <div className="grid h-36 w-36 shrink-0 place-items-center">
        <motion.div
          className="grid h-32 w-32 place-items-center rounded-full bg-secondary/15"
          animate={{ scale: running && !reduce ? p.scale : 0.8 }}
          transition={{ duration: running ? p.secs : 0.3, ease: 'easeInOut' }}
        >
          <AnimatePresence mode="wait">
            <motion.span key={running ? p.label : 'idle'} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-center text-sm font-medium" aria-live="polite">
              {running ? <>{p.label}<br /><span className="num text-muted">{left}</span></> : finished ? 'Done' : 'Ready'}
            </motion.span>
          </AnimatePresence>
        </motion.div>
      </div>
      <div className="text-sm">
        <p className="font-medium">Two-minute breathing break</p>
        <p className="mt-1 max-w-prose text-muted">In for 4 seconds, hold for 4, out for 6, eight times. A slower out-breath is a common way to settle down when stress is high. Log your stress before and after if you want to see the difference.</p>
        <div className="mt-3 flex items-center gap-3">
          <button className="btn-primary" onClick={() => { if (!running && (finished || t === 0)) setT(0); setRunning(!running); }}>{running ? 'Pause' : finished ? 'Again' : t > 0 ? 'Resume' : 'Start'}</button>
          <span className="num text-muted">Round {Math.min(round + 1, ROUNDS)} of {ROUNDS}</span>
        </div>
      </div>
    </div>
  );
}

export default function GutBrain() {
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const [selected, setSelected] = useState(0);
  const run = useMutation({
    mutationFn: () => post('/ai/personalised-insights'),
    onSuccess: (r: any) => { notify(r.data.savedInsights ? `Analysis complete. ${r.data.savedInsights} insights saved.` : 'Analysis complete'); refresh(); },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  const d: any = run.data?.data;
  const available = d?.correlations.filter((c: any) => c.available) ?? [];
  const chosen = available[selected];
  return (
    <>
      <PageHeader title="Gut-brain" description="Checks whether stress, mood, sleep and water move together with your digestive symptoms, using the days you logged both." />
      <Section title="Your correlations" actions={<button className="btn-primary" onClick={() => run.mutate()} disabled={run.isPending}>{run.isPending ? 'Calculating' : d ? 'Recalculate' : 'Calculate'}</button>}>
        {!d ? <p className="text-sm text-muted">Press Calculate to analyse up to 90 days of records. Each pair needs at least 10 days with both values.</p> : (
          <div className="space-y-4">
            <p className="text-sm text-muted">{d.observation.daysWithRecords} days with records, {d.observation.from} to {d.observation.to}.</p>
            <ul className="divide-y divide-line rounded-md border border-line bg-surface">
              {d.correlations.map((c: any, i: number) => {
                const idx = available.indexOf(c);
                return (
                  <li key={i} className={`grid gap-2 px-4 py-3 text-sm sm:grid-cols-[1fr_12rem] ${c.available ? 'cursor-pointer hover:bg-sunken/60' : ''} ${idx === selected && c.available ? 'bg-sunken/60' : ''}`} onClick={() => c.available && setSelected(idx)}>
                    <div>
                      <p className="font-medium">{sentence(c.xLabel)} and {c.yLabel}</p>
                      <p className="text-muted">{c.available ? c.interpretation : c.reason}</p>
                    </div>
                    {c.available && (
                      <div className="self-center">
                        {/* r on a -1 to 1 line, with the 95% range drawn behind it */}
                        <div className="relative h-4" aria-label={`r ${c.r}, 95% range ${c.ci95[0]} to ${c.ci95[1]}, n ${c.n}`} role="img">
                          <span className="absolute left-1/2 top-0 h-4 w-px bg-line" />
                          <span className="absolute top-1.5 h-1 rounded bg-secondary/30" style={{ left: `${(c.ci95[0] + 1) * 50}%`, width: `${(c.ci95[1] - c.ci95[0]) * 50}%` }} />
                          <span className="absolute top-0.5 h-3 w-1 rounded bg-secondary" style={{ left: `calc(${(c.r + 1) * 50}% - 2px)` }} />
                        </div>
                        <p className="num mt-1 flex justify-between text-xs text-muted"><span>-1</span><span>r = {c.r}, n = {c.n}</span><span>1</span></p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {chosen && (
              <ChartFrame title={`${sentence(chosen.xLabel)} against ${chosen.yLabel}, one dot per day`} summary={chosen.interpretation} height={260} rows={chosen.points} columns={[{ key: 'x', label: chosen.xLabel }, { key: 'y', label: chosen.yLabel }]}>
                <ScatterPlot points={chosen.points} xLabel={sentence(chosen.xLabel)} yLabel={sentence(chosen.yLabel)} />
              </ChartFrame>
            )}
            <p className="text-xs text-muted">A correlation shows two things moving together. It cannot show which one causes the other, or whether something else drives both. <Link to="/blog/correlation-is-not-cause" className="text-secondary hover:underline">How to read this page</Link></p>
          </div>
        )}
      </Section>
      <Section title="Take a break"><Breathing /></Section>
      <p className="mb-6 text-sm">Cravings can follow stress too. <Link to="/app/cravings" className="text-secondary hover:underline">See your craving patterns</Link></p>
      <Disclaimer />
    </>
  );
}
