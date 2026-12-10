import { Link } from 'react-router-dom';
import { Disclaimer } from '../../components/common/Disclaimer';
import { usePageTitle } from '../../components/common/PageHeader';

function Page({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  usePageTitle(title);
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="font-brand text-3xl font-semibold">{title}</h1>
      {intro && <p className="mt-3 text-lg text-muted">{intro}</p>}
      <div className="prose-like mt-8 space-y-6 text-[0.95rem] leading-7 [&_h2]:mt-10 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:text-ink/90">{children}</div>
    </article>
  );
}

const GROUPS: { name: string; items: [string, string][] }[] = [
  { name: 'Tracking', items: [
    ['Meals', 'Search the Indian food catalogue in English, Tamil or Hindi, set servings, portion and eating speed. Custom foods are allowed.'],
    ['Symptoms', 'Bloating, gas, acidity, discomfort, constipation, diarrhoea, nausea or your own, with severity from 1 to 10, duration and an optional link to a meal.'],
    ['Stool', 'The seven Bristol types with plain explanations, plus colour and frequency.'],
    ['Water, sleep and mood', 'Daily water against your own goal, sleep hours and quality, mood and stress.'],
    ['Cravings', 'What you craved, how strongly, and what set it off.'],
  ] },
  { name: 'Understanding', items: [
    ['Gut score', 'A 0 to 100 wellness indicator from seven weighted factors over the last week. Every factor and weight is shown.'],
    ['Food reaction simulator', 'Results from three trained models and written rules for a meal you are about to eat.'],
    ['Personal food badges', 'Safe, watch or likely trigger for each food, worked out from your own meals and symptoms.'],
    ['Bloating and IBS pattern pages', 'Possible bloating triggers and an experimental symptom-pattern indicator, each with a data sufficiency label.'],
    ['Gut-brain page', 'Correlations between stress, mood, sleep, water and symptoms, with sample size and a 95% confidence range.'],
    ['Best and worst days', 'Your calmest and roughest days compared side by side.'],
    ['Digital Gut Twin', 'A profile of your eating times, frequent foods, symptom patterns and recent changes, with the source of each observation.'],
    ['Nutrients', 'Estimated protein, iron, fibre, calcium and vitamin C against ICMR-NIN 2020 and WHO reference values.'],
  ] },
  { name: 'Planning', items: [
    ['Meal planner', 'A day of Indian meals that fits your diet type, leaves out your trigger foods and can switch to low-FODMAP foods only.'],
    ['Reintroduction challenge', 'Test one food over three days with a growing serving.'],
    ['Probiotic and fermented foods', 'Curd, buttermilk, idli, kanji, pazhaya sadam and more, ranked for you, with reasons.'],
    ['Water schedule', 'Your daily goal spread across waking hours, with today\'s progress.'],
  ] },
  { name: 'Records', items: [
    ['Reports', 'Daily, weekly, monthly, meal, symptom, water and sleep, gut score, pattern and doctor summary reports, as PDF or CSV.'],
    ['Model card', 'The dataset, test results and limits of every model, in one page.'],
  ] },
];

export function Features() {
  return (
    <Page title="Features" intro="Everything GutGenome can do today. Each item is built and works with your saved records.">
      {GROUPS.map((g) => (
        <section key={g.name}>
          <h2>{g.name}</h2>
          <dl className="mt-3 divide-y divide-line border-y border-line">
            {g.items.map(([t, d]) => (
              <div key={t} className="grid gap-1 py-3 sm:grid-cols-[14rem_1fr]">
                <dt className="font-medium">{t}</dt>
                <dd className="text-sm text-muted">{d}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <h2>Not included, on purpose</h2>
      <p>GutGenome does not estimate gut bacteria diversity, "gut age", nutrient absorption, inflammation or infection. These need lab tests such as stool sequencing or blood work. Showing a number for them without that data would be a made-up number.</p>
    </Page>
  );
}

export function About() {
  return (
    <Page title="About GutGenome" intro="An undergraduate bioinformatics project that joins web development, health data analysis and machine learning.">
      <p>GutGenome was built by Mohith Israel, a third-year Computer Science and Engineering student at SIMATS Engineering (Saveetha Institute of Medical and Technical Sciences), as a project development course final product.</p>
      <h2>Why Indian food</h2>
      <p>Most digestive tracking apps are built around Western food lists. There is very little lab data on the FODMAP content of Indian dishes, and a 2023 survey of 604 people in India (Abraham et al., JGH Open) found that food intolerances varied widely from person to person. That points toward tracking each person's own reactions instead of handing everyone the same list of foods to avoid. GutGenome is built around that idea.</p>
      <h2>What it is and is not</h2>
      <ul>
        <li>It is a tracker with explainable analysis of your own records.</li>
        <li>It is not a medical device, and it does not diagnose IBS, intolerances or any other condition.</li>
        <li>Its trained models learned from a synthetic dataset, which is labelled as such everywhere it matters.</li>
      </ul>
      <h2>Credits</h2>
      <p>The food pictures for cooked dishes, drinks and sweets were drawn for this project. Whole fruit, a few vegetables and some packaged and fast foods use Microsoft's Fluent Emoji set, which is free to use under the MIT licence. Fonts are Inter and Poppins (SIL Open Font Licence).</p>
      <Disclaimer />
    </Page>
  );
}

export function HowItWorks() {
  return (
    <Page title="How it works" intro="Where each number on your dashboard comes from.">
      <h2>1. You record</h2>
      <p>Meals, symptoms, water, sleep, mood, stool and cravings are saved to your account in MongoDB. Food entries pull nutrition, tags and an estimated FODMAP level from the built-in catalogue.</p>
      <h2>2. The API calculates</h2>
      <p>The Express API works out your gut score, meal scores, nutrient estimates and dashboard numbers straight from your records. The gut score uses a fixed weighted formula with a version number, so the same records always give the same score.</p>
      <h2>3. The AI service analyses</h2>
      <p>For pattern questions, the API sends a summary of your records to a separate Python service. It runs three kinds of analysis and keeps them apart in every answer:</p>
      <ul>
        <li>Rules: written checks such as "spicy, fatty and late meal", with points you can read.</li>
        <li>Trained models: a Random Forest and a Logistic Regression model, trained on a labelled synthetic dataset and tested on data they never saw.</li>
        <li>Statistics: food associations, correlations with confidence ranges, and best versus worst days, all on your own data.</li>
      </ul>
      <h2>4. You see the reasons</h2>
      <p>Every result shows what it was based on, how much data it had, and what it cannot tell you. The model card page lists each model's test scores next to simple baselines.</p>
      <p><Link to="/register" className="font-medium text-secondary hover:underline">Create an account</Link> to try it with your own records.</p>
    </Page>
  );
}

export function Pricing() {
  return (
    <Page title="Pricing" intro="GutGenome is a student project and is free to use.">
      <p>There are no paid plans, no trial period and no payment system. Every feature is available to every account.</p>
      <p>If the project grows beyond college, any paid option would be announced here first, and existing records would stay yours to export or delete.</p>
    </Page>
  );
}

export function Privacy() {
  return (
    <Page title="Privacy policy" intro="Plain answers about what GutGenome stores and why.">
      <h2>What is stored</h2>
      <p>Your name, email, a hashed password (never the password itself), the optional profile details you enter, and the records you log. Health records are treated as sensitive.</p>
      <h2>How it is protected</h2>
      <ul>
        <li>Passwords are hashed with bcrypt.</li>
        <li>Sessions use short-lived access tokens and a refresh token in an HttpOnly cookie, which page scripts cannot read.</li>
        <li>Every request is checked against your account, so no one else can read or change your records.</li>
        <li>Login attempts are rate limited.</li>
      </ul>
      <h2>Who sees your data</h2>
      <p>Only you. Records are not sold, shared or used for advertising. The AI service receives a summary of your records to analyse them and does not keep a copy.</p>
      <h2>Deleting your data</h2>
      <p>Settings has a button that deletes your account and every record linked to it. This cannot be undone.</p>
      <p>GutGenome is a college project and does not claim compliance with any health data regulation.</p>
    </Page>
  );
}

export function Terms() {
  return (
    <Page title="Terms and conditions" intro="Short version: use GutGenome to understand your habits, not to replace a doctor.">
      <ul>
        <li>GutGenome is an educational project offered as it is, without guarantees.</li>
        <li>Nothing in the app is medical advice. If symptoms are strong, keep coming back, or come with blood, fever, weight loss or vomiting, see a doctor.</li>
        <li>You are responsible for the accuracy of what you log.</li>
        <li>Do not try to access other people's accounts or disrupt the service.</li>
        <li>The project team may change or stop the service at any time.</li>
      </ul>
      <Disclaimer />
    </Page>
  );
}
