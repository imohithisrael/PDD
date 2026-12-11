import { useRouter } from 'expo-router';
import { LinkGroup, LinkRow, Screen } from '../../src/components/ui';

export default function Plan() {
  const router = useRouter();
  return (
    <Screen title="Plan" intro="Plan meals around your own reactions, test foods one at a time, and look anything up in the food guide.">
      <LinkGroup>
        <LinkRow icon="calendar-outline" title="Meal planner" sub="A day of Indian meals that fits your diet" onPress={() => router.push('/meal-plan')} />
        <LinkRow icon="repeat-outline" title="Reintroduction challenge" sub="Test one food over three days" onPress={() => router.push('/reintroduction')} />
        <LinkRow icon="nutrition-outline" title="Probiotic foods" sub="Fermented foods from Indian kitchens, ranked for you" onPress={() => router.push('/probiotics')} />
        <LinkRow icon="book-outline" title="Food guide" sub="376 foods with pictures, nutrition and FODMAP level" onPress={() => router.push('/food-guide')} />
        <LinkRow icon="bookmark-outline" title="My foods" sub="Dishes you saved yourself" onPress={() => router.push('/my-foods')} last />
      </LinkGroup>
    </Screen>
  );
}
