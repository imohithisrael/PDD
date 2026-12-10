import { Link, useParams } from 'react-router-dom';
import NotFound from './NotFound';
import { usePageTitle } from '../../components/common/PageHeader';

// Short educational articles written for the project. They explain ideas the app uses; they are not medical advice.
const POSTS = [
  {
    slug: 'fodmaps-and-indian-food',
    title: 'FODMAPs and Indian food',
    date: '2026-11-20',
    summary: 'What FODMAPs are, why Indian meals are hard to sort, and why GutGenome looks at your own reactions.',
    body: [
      'FODMAPs are short-chain carbohydrates that some people do not absorb well in the small intestine. When they reach the large intestine, gut bacteria ferment them, which makes gas and draws in water. In people with sensitive guts that can mean bloating, pain or loose stools. The low-FODMAP approach was developed by researchers at Monash University in Australia, and it has three steps: cut FODMAPs down for a few weeks, bring foods back one at a time, then settle on a personal diet.',
      'Indian food is tricky to sort. Onion and garlic go into most curries, dals and pulses are everyday staples, and wheat, milk and many fruits are common too. Rajole and colleagues (2022) analysed traditional Indian regional recipes and found most of them were high in FODMAPs. Very few Indian dishes have been lab tested, so GutGenome labels each catalogue food with an estimated level based on its main ingredients, shown as a green, amber or red light.',
      'There is a second problem with fixed lists. A 2023 survey of 400 healthy people and 204 people with IBS in India (Abraham et al., JGH Open) found that reported food intolerances varied widely from one person to the next, and the authors argued for individualised diets over a universal low-FODMAP list. That is why GutGenome gives every food a personal badge from your own records, and why the reintroduction challenge exists: it lets you test one food at a time instead of avoiding a whole category for good.',
      'A strict low-FODMAP diet is meant to be short-term, and it is best done with a dietitian. Cutting out many foods for a long time can make meals less varied than they need to be.',
    ],
  },
  {
    slug: 'bristol-stool-chart',
    title: 'The Bristol stool chart in plain words',
    date: '2026-11-27',
    summary: 'Seven types, what they roughly tell you, and when to stop tracking and see a doctor.',
    body: [
      'The Bristol stool form scale was published by Lewis and Heaton in 1997 in the Scandinavian Journal of Gastroenterology. They showed that the shape of stool gives a rough idea of how long food took to pass through the gut. It sorts stool into seven types, from separate hard lumps (type 1) to fully watery (type 7).',
      'Types 1 and 2 usually mean slow transit and lean toward constipation. Types 3 and 4 are the usual range. Types 5 to 7 mean faster transit, with 6 and 7 leaning toward diarrhoea. One odd day means very little. A pattern over weeks says more, which is why GutGenome shows your stool history as a chart and not as a verdict.',
      'Colour matters too. Most colour changes come from food: green from leafy vegetables, red from beetroot, black from iron tablets. Black tarry stool or blood that is not explained by food needs a doctor soon. So do diarrhoea that lasts more than a couple of days, or stool that stays pale.',
      'GutGenome records type, colour and frequency, and it never turns a stool type into a diagnosis.',
    ],
  },
  {
    slug: 'correlation-is-not-cause',
    title: 'Reading your gut-brain page',
    date: '2026-12-04',
    summary: 'What a correlation of 0.45 with 21 days of data means, and what it does not mean.',
    body: [
      'The gut-brain page compares two things you log, day by day. For example: on days with higher stress, was your symptom load higher too? The answer is a correlation coefficient, r, between -1 and 1. Zero means no straight-line relationship. Values near 1 mean the two rise together, and values near -1 mean one rises as the other falls.',
      'Every correlation on the page comes with n, the number of days that had both values, and a 95% confidence range. With 10 days, a correlation of 0.4 has a wide range that can include zero, so GutGenome says there is no clear link. With 40 days, the same 0.4 is more convincing. The app will not calculate a correlation at all with fewer than 10 paired days.',
      'A correlation is not a cause. Stress and symptoms might move together because stress affects digestion, because symptoms are stressful, or because a third thing, like poor sleep or exam week, drives both. The page shows patterns worth thinking about. It cannot tell you which way the arrow points.',
    ],
  },
];

export function Blog() {
  usePageTitle('Blog');
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="font-brand text-3xl font-semibold">Blog</h1>
      <p className="mt-3 text-muted">Short educational articles about the ideas behind GutGenome. They are not medical advice.</p>
      <ul className="mt-8 divide-y divide-line border-y border-line">
        {POSTS.map((p) => (
          <li key={p.slug} className="py-5">
            <p className="num text-xs text-muted">{new Date(p.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <Link to={`/blog/${p.slug}`} className="mt-1 block text-lg font-semibold hover:text-secondary">{p.title}</Link>
            <p className="mt-1 text-sm text-muted">{p.summary}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BlogPost() {
  const { slug } = useParams();
  const post = POSTS.find((p) => p.slug === slug);
  usePageTitle(post?.title ?? 'Page not found');
  if (!post) return <NotFound />;
  return (
    <article className="mx-auto max-w-prose px-4 py-12 sm:px-6">
      <Link to="/blog" className="text-sm text-secondary hover:underline">All articles</Link>
      <h1 className="mt-4 font-brand text-3xl font-semibold">{post.title}</h1>
      <p className="num mt-2 text-sm text-muted">{new Date(post.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}. Educational article, not medical advice.</p>
      <div className="mt-8 space-y-5 text-[1.02rem] leading-8">
        {post.body.map((para, i) => <p key={i}>{para}</p>)}
      </div>
    </article>
  );
}
