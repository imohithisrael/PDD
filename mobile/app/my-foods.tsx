import { View } from 'react-native';
import { FodmapDots, fodmapFromLevel } from '../src/components/FoodChip';
import { FoodImage } from '../src/components/FoodImage';
import { Row, Screen, T } from '../src/components/ui';
import { CustomFoodForm } from '../src/features/forms';
import { RecordList } from '../src/features/RecordList';
import { CATEGORY_LABELS } from '../src/lib/foodSearch';
import type { CustomFood } from '../src/lib/types';

export default function MyFoods() {
  return (
    <Screen title="My foods" intro="Save dishes and packaged foods that are not in the catalogue, such as a family recipe or a snack from a local bakery. Saved foods show up first when you search, and they get their own personal badge once you have eaten them a few times.">
      <RecordList<CustomFood>
        endpoint="/my-foods" queryKey="my-foods" label="saved foods" addLabel="Save a food" emptyPicture="other"
        emptyText="Anything you eat often that the search can't find can be saved here once and reused in every meal."
        renderForm={({ initial, close }) => <CustomFoodForm initial={initial} close={close} />}
        renderRow={(f) => (
          <Row gap={10} style={{ alignItems: 'flex-start' }}>
            <FoodImage food={{ id: `my-${f._id}`, category: f.category, custom: true }} size={40} />
            <View style={{ flex: 1, gap: 2 }}>
              <Row gap={6}><FodmapDots light={fodmapFromLevel(f.fodmap)} /><T size={15} weight="500">{f.name}</T></Row>
              <T tone="muted" size={12}>{CATEGORY_LABELS[f.category] ?? f.category} · {f.serving}</T>
              <T size={12} mono>{f.nutrition.kcal} kcal · {f.nutrition.proteinG} g protein · {f.nutrition.fibreG} g fibre</T>
            </View>
          </Row>
        )}
      />
      <T tone="muted" size={12} style={{ marginTop: 14 }}>Deleting a saved food does not change meals you already logged with it. The simulator can no longer use it after it is deleted.</T>
    </Screen>
  );
}
