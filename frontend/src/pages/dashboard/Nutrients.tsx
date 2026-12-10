import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Meter } from '../../components/charts/Charts';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { RangeSelect } from '../../components/common/RangeSelect';
import { EmptyState, QueryState } from '../../components/common/States';
import { get } from '../../services/api';

export default function Nutrients() {
  const [days, setDays] = useState(7);
  const q = useQuery({ queryKey: ['nutrients', days], queryFn: () => get('/nutrients', { days }) });
  return (
    <>
      <PageHeader title="Nutrients" description="Estimated daily intake from the meals you logged, next to reference values for healthy adults." actions={<RangeSelect value={days} onChange={setDays} options={[7, 14, 30]} />} />
      <QueryState query={q} isEmpty={(d: any) => d.loggedDays === 0} empty={<EmptyState title="No meals in this period" picture="other">Log meals from the catalogue to see nutrient estimates.</EmptyState>}>
        {(d: any) => (
          <>
            <p className="mb-5 text-sm text-muted">Average over {d.loggedDays} day{d.loggedDays > 1 ? 's' : ''} with meals. About {d.kcalPerDay} kcal a day.{d.customItemsWithoutData > 0 && ` ${d.customItemsWithoutData} custom food${d.customItemsWithoutData > 1 ? 's have' : ' has'} no nutrition data and add nothing here.`}</p>
            <div className="overflow-x-auto rounded-md border border-line bg-surface">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="px-4 py-2.5 font-medium">Nutrient</th><th className="px-4 py-2.5 text-right font-medium">Your average</th><th className="px-4 py-2.5 text-right font-medium">Reference</th><th className="w-1/3 px-4 py-2.5 font-medium">Against the lower reference</th></tr></thead>
                <tbody>
                  {d.nutrients.map((n: any) => (
                    <tr key={n.key} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-3">{n.label}<span className="block text-xs text-muted">{n.referenceNote}</span></td>
                      <td className="num px-4 py-3 text-right">{n.averagePerDay} {n.unit}</td>
                      <td className="num px-4 py-3 text-right text-muted">{n.reference[0] === n.reference[1] ? n.reference[0] : `${n.reference[0]} to ${n.reference[1]}`} {n.unit}</td>
                      <td className="px-4 py-3"><div className="flex items-center gap-2"><Meter value={Math.min(n.percentOfLower, 150)} max={150} label={`${n.label} ${n.percentOfLower}%`} tone={n.percentOfLower < 70 ? 'warn' : 'secondary'} /><span className="num w-10 text-right text-xs">{n.percentOfLower}%</span></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-muted">{d.source}</p>
            <Section title="Dietary diversity" className="mt-8" description={`${d.diversity.distinctFoods} different foods, covering ${d.diversity.groupCount} of ${d.diversity.groupTotal} food groups.`}>
              <div className="flex flex-wrap gap-2">
                {['Cereals and millets', 'Pulses', 'Vegetables', 'Fruit', 'Milk and curd', 'Nuts and seeds', 'Fermented foods', 'Egg, fish and meat'].map((g) => (
                  <span key={g} className={`rounded border px-2.5 py-1 text-sm ${d.diversity.foodGroups.includes(g) ? 'border-secondary/50 bg-secondary/10' : 'border-dashed border-line text-muted'}`}>{g}</span>
                ))}
              </div>
            </Section>
            <p className="rounded-md bg-sunken px-3.5 py-3 text-xs text-muted">{d.caveat} If you are worried about a deficiency, a doctor can order a blood test.</p>
          </>
        )}
      </QueryState>
    </>
  );
}
