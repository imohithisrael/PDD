import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FodmapLightDots } from '../../components/common/FoodChip';
import { FoodImage } from '../../components/common/FoodImage';
import { TryDemoButton } from '../../components/common/TryDemoButton';
import type { FodmapLight } from '../../types';
import { usePageTitle } from '../../components/common/PageHeader';

// One example day, written to match what the synthetic demo account produces.
const DAY: { time: string; kind: 'meal' | 'symptom' | 'note'; text: string; light?: FodmapLight; sub?: string; foods?: string[] }[] = [
  { time: '08:10', kind: 'meal', text: 'Idli, sambar, coconut chutney', light: 'amber', sub: 'Meal score 80', foods: ['idli', 'sambar', 'coconut-chutney'] },
  { time: '13:20', kind: 'meal', text: 'Curd rice', light: 'amber', sub: 'Meal score 60', foods: ['curd-rice'] },
  { time: '15:05', kind: 'symptom', text: 'Bloating, 6 of 10', sub: 'Linked to lunch' },
  { time: '17:00', kind: 'meal', text: 'Buttermilk', light: 'amber', foods: ['buttermilk'] },
  { time: '21:40', kind: 'meal', text: 'Chapati, chana masala', light: 'red', sub: 'Late dinner', foods: ['chapati', 'chana-masala'] },
  { time: '23:00', kind: 'symptom', text: 'Acidity, 5 of 10' },
];

const SHOWCASE: [string, string][] = [
  ['idli', 'Idli'], ['masala-dosa', 'Masala dosa'], ['veg-biryani', 'Biryani'], ['filter-coffee', 'Filter coffee'],
  ['chole-bhature', 'Chole bhature'], ['pani-puri', 'Pani puri'], ['jalebi', 'Jalebi'], ['mango-lassi', 'Mango lassi'],
  ['ragi-mudde', 'Ragi mudde'], ['fish-curry', 'Fish curry'], ['veg-momos', 'Momos'], ['masala-chai', 'Masala chai'],
  ['dhokla', 'Dhokla'], ['rasgulla', 'Rasgulla'], ['butter-naan', 'Butter naan'], ['coconut-water', 'Coconut water'],
];

const FEATURES = [
  { title: 'Logs that know Indian food', body: 'A catalogue of South and North Indian dishes, millets and fermented foods, with Tamil and Hindi names, serving sizes and estimated nutrition.' },
  { title: 'Your own trigger foods', body: 'For each food you eat, GutGenome counts how often symptoms followed it compared with your other meals, and labels it safe, watch or likely trigger.' },
  { title: 'A food reaction simulator', body: 'Pick a meal before you eat it. Three trained models and a set of written rules each give a result, side by side, with the reasons.' },
  { title: 'Gut-brain patterns', body: 'Stress, mood and sleep are compared with your symptoms. Every correlation shows how many days it used and a confidence range.' },
  { title: 'Reintroduction challenges', body: 'Test one food over three days with a growing serving, and get a personal verdict at the end.' },
  { title: 'Reports to keep or share', body: 'Weekly, monthly and doctor-ready summaries as PDF or CSV, rebuilt from your records every time you download them.' },
];

const STEPS = [
  { title: 'Log your day', body: 'Meals, water, symptoms, sleep, stress and stool. Most entries take a few taps.' },
  { title: 'Let the records build up', body: 'After about a week the gut score unlocks. After two weeks, food patterns start to mean something.' },
  { title: 'Read the patterns', body: 'See which foods and habits line up with your bad days, and how sure the app is about each one.' },
  { title: 'Test and adjust', body: 'Try a meal plan without your triggers, or run a reintroduction challenge to check a suspect food.' },
];

const FAQ = [
  { q: 'Does GutGenome test my gut bacteria?', a: 'No. It works only from what you record. Measuring gut bacteria needs a stool sequencing test from a lab, and GutGenome does not use one.' },
  { q: 'Can it tell me if I have IBS or an intolerance?', a: 'No. It shows patterns in your own records, such as "bloating followed curd rice 5 times out of 7". Only a doctor can diagnose a condition.' },
  { q: 'Where do the AI results come from?', a: 'Three scikit-learn models trained on a clearly labelled synthetic dataset, a set of written rules, and statistics on your own records. Each result says which of these it came from.' },
  { q: 'How accurate are the nutrition numbers?', a: 'They are rounded estimates per serving. Home recipes vary a lot, so treat them as a rough guide.' },
  { q: 'Who can see my records?', a: 'Only you. Every request is checked against your account, and you can delete your account and all its records from settings.' },
];

export default function Landing() {
  usePageTitle('');
  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-20">
        <div>
          <h1 className="font-brand text-3xl font-semibold leading-tight sm:text-[2.9rem] sm:leading-[1.1]">Find out which foods sit well with you.</h1>
          <p className="mt-5 max-w-prose text-lg text-muted">
            Log idli, sambar, curd rice and the rest of your day. GutGenome looks through your own records and shows which meals tend to come before bloating, acidity or a bad night.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/register" className="btn-primary px-5 py-2.5 text-base">Create a free account <ArrowRight className="h-4 w-4" /></Link>
            <TryDemoButton className="btn-quiet px-5 py-2.5 text-base" />
          </div>
          <p className="mt-3 text-sm text-muted">The demo opens a private copy of 90 days of synthetic records. No sign-up, and it deletes itself after a day. <Link to="/how-it-works" className="text-secondary hover:underline">See how it works</Link></p>
          <p className="mt-6 max-w-prose text-xs text-muted">An undergraduate bioinformatics project. It tracks and explains patterns. It does not diagnose.</p>
        </div>

        <motion.figure initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="panel overflow-hidden">
          <figcaption className="flex items-center justify-between border-b border-line px-4 py-3 text-sm">
            <span className="font-medium">Tuesday</span>
            <span className="text-xs text-muted">Example from the synthetic demo account</span>
          </figcaption>
          <ol className="relative px-4 py-3">
            <span className="absolute bottom-5 left-[4.6rem] top-5 w-px bg-line" aria-hidden="true" />
            {DAY.map((e, i) => (
              <motion.li key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + i * 0.08 }} className="relative flex items-start gap-4 py-2">
                <span className="num w-12 shrink-0 pt-0.5 text-xs text-muted">{e.time}</span>
                <span className={`relative z-10 mt-1.5 h-2 w-2 shrink-0 rounded-full ${e.kind === 'symptom' ? 'bg-warn' : 'bg-secondary'}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm text-ink">
                    {e.light && <FodmapLightDots light={e.light} />}
                    {e.text}
                  </span>
                  {e.sub && <span className="block text-xs text-muted">{e.sub}</span>}
                </span>
                {e.foods && (
                  <span className="hidden shrink-0 -space-x-2 sm:flex" aria-hidden="true">
                    {e.foods.map((id) => <FoodImage key={id} sprite food={{ id, category: 'other' }} size="sm" className="ring-2 ring-surface" />)}
                  </span>
                )}
              </motion.li>
            ))}
          </ol>
          <div className="border-t border-line bg-accent/60 px-4 py-3 text-sm dark:bg-accent">
            <p className="font-medium text-primary">What GutGenome noticed over three months</p>
            <p className="mt-1 text-ink">Meals with curd, milk or paneer were followed by a symptom about 8 times in 10, against about 3 in 10 for other meals. Symptom load also rose on high-stress days (r about 0.4 across 86 days).</p>
          </div>
        </motion.figure>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6" aria-labelledby="foods-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="foods-heading" className="font-brand text-2xl font-semibold">Built around the food you actually eat</h2>
            <p className="mt-2 max-w-prose text-sm text-muted">376 meals, snacks, sweets, fruit and drinks from every part of India, each with Tamil and Hindi names, a serving size, estimated nutrition and a FODMAP level. Anything missing can be saved as your own food.</p>
          </div>
        </div>
        <ul className="mt-6 grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-8">
          {SHOWCASE.map(([id, name], i) => (
            <li key={id} className={`flex-col items-center gap-1.5 text-center ${i < 8 ? 'flex' : i < 12 ? 'hidden sm:flex' : 'hidden lg:flex'}`}>
              <FoodImage sprite food={{ id, category: 'other' }} size="fill" className="max-w-[5.5rem]" />
              <span className="text-xs text-muted">{name}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="font-brand text-2xl font-semibold">What it does</h2>
          <div className="mt-8 grid gap-x-10 gap-y-8 md:grid-cols-2">
            {FEATURES.map((f) => (
              <div key={f.title} className="border-l-2 border-secondary/40 pl-4">
                <h3 className="font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm text-muted">{f.body}</p>
              </div>
            ))}
          </div>
          <Link to="/features" className="mt-8 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline">All features <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="font-brand text-2xl font-semibold">How it works</h2>
        <ol className="mt-8 grid gap-6 md:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="num text-sm font-semibold text-secondary">Step {i + 1}</span>
              <h3 className="mt-1 font-semibold">{s.title}</h3>
              <p className="mt-1 text-sm text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 className="font-brand text-2xl font-semibold">Under the hood</h2>
            <p className="mt-3 text-sm text-muted">Three separate services talk to each other. The browser only ever talks to the API.</p>
          </div>
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-muted"><th className="py-2 pr-4 font-medium">Service</th><th className="py-2 pr-4 font-medium">Built with</th><th className="py-2 font-medium">Job</th></tr></thead>
            <tbody>
              <tr className="border-b border-line"><td className="py-3 pr-4 font-medium">Web app</td><td className="py-3 pr-4 text-muted">React, TypeScript, Tailwind, Recharts</td><td className="py-3">Forms, charts and pages</td></tr>
              <tr className="border-b border-line"><td className="py-3 pr-4 font-medium">API</td><td className="py-3 pr-4 text-muted">Node.js, Express, MongoDB</td><td className="py-3">Accounts, records, gut score, reports</td></tr>
              <tr><td className="py-3 pr-4 font-medium">AI service</td><td className="py-3 pr-4 text-muted">Python, Flask, scikit-learn, pandas</td><td className="py-3">Trained models, rules and statistics</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <h2 className="font-brand text-2xl font-semibold">Questions</h2>
        <div className="mt-6 divide-y divide-line border-y border-line">
          {FAQ.map((f) => (
            <details key={f.q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between font-medium">
                {f.q}
                <span className="text-muted transition-transform group-open:rotate-45" aria-hidden="true">+</span>
              </summary>
              <p className="mt-2 text-sm text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
