import { useRouter } from 'expo-router';
import { LinkGroup, LinkRow, Screen, Section } from '../../src/components/ui';
import { QuickWater } from '../../src/features/widgets';

// Everything you can log, one tap away.
export default function Track() {
  const router = useRouter();
  return (
    <Screen title="Track" intro="Log things as they happen. A few seconds each time is enough, and the patterns get clearer with every day of records.">
      <LinkGroup>
        <LinkRow icon="restaurant-outline" title="Meals" sub="Indian food search in English, Tamil or Hindi" onPress={() => router.push('/meals')} />
        <LinkRow icon="pulse-outline" title="Symptoms" sub="Bloating, acidity, gas and more, with severity" onPress={() => router.push('/symptoms')} />
        <LinkRow icon="ellipse-outline" title="Stool" sub="The seven Bristol types, colour and frequency" onPress={() => router.push('/stool')} />
        <LinkRow icon="water-outline" title="Water" sub="Today's schedule against your own goal" onPress={() => router.push('/water')} />
        <LinkRow icon="moon-outline" title="Sleep and mood" sub="Hours slept, sleep quality, mood and stress" onPress={() => router.push('/sleep-mood')} />
        <LinkRow icon="ice-cream-outline" title="Cravings" sub="What you craved, how strongly, and why" onPress={() => router.push('/cravings')} last />
      </LinkGroup>
      <Section title="Quick water"><QuickWater /></Section>
    </Screen>
  );
}
