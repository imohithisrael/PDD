import { useQuery } from '@tanstack/react-query';
import { Disclaimer } from '../../components/common/Disclaimer';
import { FodmapLightDots, PersonalBadge } from '../../components/common/FoodChip';
import { FoodImage } from '../../components/common/FoodImage';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { QueryState } from '../../components/common/States';
import { useAuth } from '../../context/AuthContext';
import { get } from '../../services/api';
import { sentence } from '../../utils/format';

export default function Probiotics() {
  const { user } = useAuth();
  const lang = user?.preferences?.language;
  const q = useQuery({ queryKey: ['probiotics'], queryFn: () => get('/recommendations/probiotic') });
  return (
    <>
      <PageHeader title="Probiotic and fermented foods" description="Everyday fermented foods from Indian kitchens, filtered by your diet type and ranked using your own reactions. Each one says why it is on the list." />
      <QueryState query={q}>
        {(d: any) => (
          <>
            <p className="mb-5 text-sm text-muted">Diet: {sentence(d.dietType)}. {d.personalNote}</p>
            <ul className="divide-y divide-line rounded-md border border-line bg-surface">
              {d.suggestions.map((s: any) => (
                <li key={s.id} className="grid gap-3 px-4 py-4 sm:grid-cols-[4.5rem_14rem_1fr]">
                  <FoodImage food={{ id: s.id, category: s.category ?? 'other' }} size="md" />
                  <div>
                    <p className="flex items-center gap-2 font-medium"><FodmapLightDots light={s.fodmapLight} /> {s.name}</p>
                    {lang && lang !== 'en' && <p className="text-sm text-muted">{lang === 'ta' ? s.names.ta : s.names.hi}</p>}
                    <p className="mt-1 text-xs text-muted">{s.serving}</p>
                    {s.personalBadge !== 'not-enough-data' && <div className="mt-1.5"><PersonalBadge badge={s.personalBadge} small /></div>}
                  </div>
                  <ul className="list-disc space-y-0.5 pl-5 text-sm">{s.why.map((w: string) => <li key={w}>{w}</li>)}</ul>
                </li>
              ))}
            </ul>
            {d.leftOut.length > 0 && (
              <Section title="Left out for you" className="mt-8">
                <ul className="space-y-1.5 text-sm">{d.leftOut.map((l: any) => <li key={l.id}><span className="font-medium">{l.name}</span>: <span className="text-muted">{l.reason}</span></li>)}</ul>
              </Section>
            )}
            <p className="mb-6 text-sm text-muted">{d.note} GutGenome does not recommend supplements.</p>
            <Disclaimer />
          </>
        )}
      </QueryState>
    </>
  );
}
