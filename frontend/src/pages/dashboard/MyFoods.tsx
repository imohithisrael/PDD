import { FoodImage } from '../../components/common/FoodImage';
import { PageHeader } from '../../components/common/PageHeader';
import { FodmapLightDots, fodmapFromLevel } from '../../components/common/FoodChip';
import { CustomFoodForm } from '../../features/forms';
import { RecordTable } from '../../features/tracker';
import type { CustomFood } from '../../types';
import { CATEGORY_LABELS } from '../../utils/foodSearch';

export default function MyFoods() {
  return (
    <>
      <PageHeader
        title="My foods"
        description="Save dishes and packaged foods that are not in the catalogue, such as a family recipe or a snack from a local bakery. Saved foods show up first when you search in the meal tracker and the simulator, and they get their own personal badge once you have eaten them a few times."
      />
      <RecordTable<CustomFood>
        endpoint="/my-foods"
        queryKey="my-foods"
        label="saved foods"
        emptyPicture="other"
        addLabel="Save a food"
        emptyText="Anything you eat often that the search can't find can be saved here once and reused in every meal."
        columns={[
          { label: 'Food', render: (f) => <span className="flex items-center gap-2"><FoodImage food={{ id: `my-${f._id}`, category: f.category, custom: true }} size="sm" /><FodmapLightDots light={fodmapFromLevel(f.fodmap)} />{f.name}</span> },
          { label: 'Type', render: (f) => <span className="text-muted">{CATEGORY_LABELS[f.category] ?? f.category}</span> },
          { label: 'Serving', render: (f) => <span className="text-muted">{f.serving}</span> },
          { label: 'kcal', render: (f) => <span className="num">{f.nutrition.kcal}</span>, className: 'text-right' },
          { label: 'Protein', render: (f) => <span className="num">{f.nutrition.proteinG} g</span>, className: 'text-right' },
          { label: 'Fibre', render: (f) => <span className="num">{f.nutrition.fibreG} g</span>, className: 'text-right' },
        ]}
        renderForm={({ initial, close }) => <CustomFoodForm initial={initial} close={close} />}
      />
      <p className="mt-3 text-xs text-muted">Deleting a saved food does not change meals you already logged with it. The simulator can no longer use it after it is deleted.</p>
    </>
  );
}
