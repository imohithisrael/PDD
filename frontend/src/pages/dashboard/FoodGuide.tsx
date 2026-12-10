import { LayoutGrid, Plus, Rows3, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pagination } from '../../components/common/Pagination';
import { FodmapLightDots, PersonalBadge } from '../../components/common/FoodChip';
import { FoodImage } from '../../components/common/FoodImage';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { QueryState } from '../../components/common/States';
import { useBadges, useFoods } from '../../hooks/useData';
import type { Food } from '../../types';
import { sentence } from '../../utils/format';
import { CATEGORY_GROUPS, CATEGORY_LABELS, REGION_LABELS, rankFoods } from '../../utils/foodSearch';

const PER_PAGE = 40;
const VIEW_KEY = 'gg-food-guide-view';
const LIGHT_TEXT = { green: 'Low FODMAP (est.)', amber: 'Medium FODMAP (est.)', red: 'High FODMAP (est.)' } as const;

function savedView(): 'cards' | 'table' {
  try { return localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'cards'; } catch { return 'cards'; }
}

const NUTRIENTS: [keyof Food['nutrition'], string][] = [['kcal', 'kcal'], ['proteinG', 'Protein g'], ['fibreG', 'Fibre g'], ['ironMg', 'Iron mg'], ['calciumMg', 'Calcium mg'], ['vitaminCMg', 'Vitamin C mg']];

export default function FoodGuide() {
  const foods = useFoods();
  const badges = useBadges();
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('');
  const [diet, setDiet] = useState('');
  const [light, setLight] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [compare, setCompare] = useState<string[]>([]);
  const [view, setViewState] = useState<'cards' | 'table'>(savedView);
  const setView = (v: 'cards' | 'table') => { setViewState(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* private mode */ } };

  // A category value is either one category or a whole group, written as "group:Drinks".
  const inCategory = (c: string) => !category || (category.startsWith('group:') ? CATEGORY_GROUPS[category.slice(6)]?.includes(c) : c === category);
  const rows = useMemo(
    () => rankFoods(foods.data ?? [], q, (f) => inCategory(f.category) && (!region || f.region === region) && (!diet || f.diet === diet) && (!light || f.fodmapLight === light)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [foods.data, q, region, diet, light, category],
  );
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const current = Math.min(page, pages);
  const shown = rows.slice((current - 1) * PER_PAGE, current * PER_PAGE);
  const filter = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const compared = (foods.data ?? []).filter((f) => compare.includes(f.id));
  const toggle = (id: string) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= 3 ? c : [...c, id]));

  return (
    <>
      <PageHeader title="Indian food guide" description="Meals, snacks, sweets, fruit and drinks from across India, with Tamil and Hindi names, serving size, estimated nutrition and estimated FODMAP level. Tick up to three foods to compare them."
        actions={<Link to="/app/my-foods" className="btn-quiet"><Plus className="h-4 w-4" /> Add your own food</Link>} />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <input className="input lg:col-span-1" placeholder="Search: dosa, தயிர், पोहा, cola" value={q} onChange={(e) => filter(setQ)(e.target.value)} aria-label="Search foods" />
        <select className="input" value={category} onChange={(e) => filter(setCategory)(e.target.value)} aria-label="Type of food">
          <option value="">All types of food</option>
          {Object.entries(CATEGORY_GROUPS).map(([group, cats]) => (
            <optgroup key={group} label={group}>
              <option value={`group:${group}`}>All {group.toLowerCase()}</option>
              {cats.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
            </optgroup>
          ))}
        </select>
        <select className="input" value={region} onChange={(e) => filter(setRegion)(e.target.value)} aria-label="Region"><option value="">All regions</option>{Object.entries(REGION_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select className="input" value={diet} onChange={(e) => filter(setDiet)(e.target.value)} aria-label="Diet"><option value="">All diets</option><option value="vegan">Vegan</option><option value="vegetarian">Vegetarian</option><option value="eggetarian">Egg</option><option value="non-vegetarian">Non-vegetarian</option></select>
        <select className="input" value={light} onChange={(e) => filter(setLight)(e.target.value)} aria-label="FODMAP level"><option value="">Any FODMAP level</option><option value="green">Low (green)</option><option value="amber">Medium (amber)</option><option value="red">High (red)</option></select>
      </div>

      {compared.length > 0 && (
        <Section title="Comparing" actions={<button className="btn-ghost text-sm" onClick={() => setCompare([])}>Clear</button>}>
          <div className="overflow-x-auto rounded-md border border-line bg-surface">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="px-3 py-2 font-medium">Per serving</th>{compared.map((f) => <th key={f.id} className="px-3 py-2 text-right font-medium"><span className="inline-flex items-center gap-1.5"><FoodImage food={f} size="xs" />{f.name}<button aria-label={`Remove ${f.name}`} onClick={() => toggle(f.id)}><X className="h-3 w-3" /></button></span><span className="block font-normal">{f.serving}</span></th>)}</tr></thead>
              <tbody className="num">
                {NUTRIENTS.map(([k, label]) => {
                  const max = Math.max(...compared.map((f) => f.nutrition[k]));
                  return <tr key={k} className="border-b border-line/60 last:border-0"><td className="px-3 py-2 font-sans">{label}</td>{compared.map((f) => <td key={f.id} className={`px-3 py-2 text-right ${f.nutrition[k] === max && compared.length > 1 ? 'font-semibold text-primary' : ''}`}>{f.nutrition[k]}</td>)}</tr>;
                })}
                <tr><td className="px-3 py-2 font-sans">FODMAP (est.)</td>{compared.map((f) => <td key={f.id} className="px-3 py-2 text-right font-sans">{sentence(f.fodmapLight)}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <QueryState query={foods}>
        {() => (
          <>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted"><span className="num">{rows.length}</span> of <span className="num">{foods.data?.length ?? 0}</span> foods</p>
            <div className="inline-flex rounded-md border border-line bg-surface p-0.5" role="group" aria-label="Show foods as">
              <button type="button" className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-sm ${view === 'cards' ? 'bg-sunken text-ink' : 'text-muted'}`} aria-pressed={view === 'cards'} onClick={() => setView('cards')}><LayoutGrid className="h-4 w-4" /> Cards</button>
              <button type="button" className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-sm ${view === 'table' ? 'bg-sunken text-ink' : 'text-muted'}`} aria-pressed={view === 'table'} onClick={() => setView('table')}><Rows3 className="h-4 w-4" /> Table</button>
            </div>
          </div>
          {rows.length === 0 ? (
            <p className="rounded-md border border-line bg-surface px-4 py-6 text-sm text-muted">No foods match. Try another search or clear a filter, or <Link className="text-primary underline" to="/app/my-foods">save it as your own food</Link>.</p>
          ) : view === 'cards' ? (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {shown.map((f) => {
                const badge = badges.data?.badges[f.id]?.badge;
                return (
                  <li key={f.id} data-food-id={f.id} className="flex gap-3 rounded-md border border-line bg-surface p-3">
                    <FoodImage food={f} size="lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium leading-snug text-ink">{f.name}</p>
                        <input type="checkbox" className="mt-1 shrink-0" checked={compare.includes(f.id)} onChange={() => toggle(f.id)} disabled={!compare.includes(f.id) && compare.length >= 3} aria-label={`Compare ${f.name}`} title="Compare" />
                      </div>
                      <p className="truncate text-xs text-muted">{[f.names.ta, f.names.hi].filter(Boolean).join(' · ') || '\u00a0'}</p>
                      <p className="mt-1 text-xs text-muted">{f.custom ? 'Your saved food' : CATEGORY_LABELS[f.category]} · {f.serving}</p>
                      <p className="num mt-1.5 text-xs text-ink">{f.nutrition.kcal} kcal · {f.nutrition.proteinG} g protein · {f.nutrition.fibreG} g fibre</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <span className="inline-flex items-center gap-1.5"><FodmapLightDots light={f.fodmapLight} /> {LIGHT_TEXT[f.fodmapLight]}</span>
                        {badge && badge !== 'not-enough-data' && <PersonalBadge badge={badge} small />}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
          <div className="overflow-x-auto rounded-md border border-line bg-surface">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="w-10 px-3 py-2.5"><span className="sr-only">Compare</span></th>
                  <th className="px-3 py-2.5 font-medium">Food</th>
                  <th className="px-3 py-2.5 font-medium">Tamil / Hindi</th>
                  <th className="px-3 py-2.5 font-medium">Serving</th>
                  <th className="px-3 py-2.5 text-right font-medium">kcal</th>
                  <th className="px-3 py-2.5 text-right font-medium">Protein</th>
                  <th className="px-3 py-2.5 text-right font-medium">Fibre</th>
                  <th className="px-3 py-2.5 font-medium">For you</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((f) => (
                  <tr key={f.id} data-food-id={f.id} className="border-b border-line/60 last:border-0 hover:bg-sunken/40">
                    <td className="px-3 py-2"><input type="checkbox" checked={compare.includes(f.id)} onChange={() => toggle(f.id)} disabled={!compare.includes(f.id) && compare.length >= 3} aria-label={`Compare ${f.name}`} /></td>
                    <td className="px-3 py-2"><span className="flex items-center gap-2.5"><FoodImage food={f} size="sm" /><span><span className="flex items-center gap-2"><FodmapLightDots light={f.fodmapLight} />{f.name}</span><span className="block text-xs text-muted">{f.custom ? 'Your saved food' : CATEGORY_LABELS[f.category]}{f.tags.length ? ` · ${f.tags.slice(0, 3).join(', ')}` : ''}</span></span></span></td>
                    <td className="px-3 py-2 text-muted">{f.names.ta || '-'}<br />{f.names.hi}</td>
                    <td className="px-3 py-2 text-muted">{f.serving}</td>
                    <td className="num px-3 py-2 text-right">{f.nutrition.kcal}</td>
                    <td className="num px-3 py-2 text-right">{f.nutrition.proteinG} g</td>
                    <td className="num px-3 py-2 text-right">{f.nutrition.fibreG} g</td>
                    <td className="px-3 py-2">{badges.data?.badges[f.id] ? <PersonalBadge badge={badges.data.badges[f.id].badge} small /> : <span className="text-xs text-muted">Not eaten yet</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
          <Pagination meta={{ page: current, pages, total: rows.length, limit: PER_PAGE }} onPage={setPage} />
          </>
        )}
      </QueryState>
      <p className="mt-3 text-xs text-muted">Nutrition values are rounded estimates per listed serving; recipes vary from home to home. FODMAP levels are estimated from main ingredients, since few Indian dishes have been lab tested. Green is low, amber medium, red high.</p>
    </>
  );
}
