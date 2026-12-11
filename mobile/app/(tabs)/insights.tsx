import { useRouter } from 'expo-router';
import { Disclaimer, LinkGroup, LinkRow, Screen } from '../../src/components/ui';

// The screens that explain your records. Each one says how much data it had to work with.
export default function Insights() {
  const router = useRouter();
  return (
    <Screen title="Insights" intro="Analyses of your saved records. Rules, trained models and statistics are always shown separately, with the reasons behind each result.">
      <LinkGroup>
        <LinkRow icon="bar-chart-outline" title="Analytics" sub="Trends across everything you log, plus best and worst days" onPress={() => router.push('/analytics')} />
        <LinkRow icon="sparkles-outline" title="Digital Gut Twin" sub="A profile of your habits and reactions over 60 days" onPress={() => router.push('/gut-twin')} />
        <LinkRow icon="flask-outline" title="Food reaction simulator" sub="Try a meal before you eat it" onPress={() => router.push('/simulator')} />
        <LinkRow icon="medkit-outline" title="AI centre" sub="Digestion analysis, bloating triggers, IBS pattern explorer" onPress={() => router.push('/ai')} />
        <LinkRow icon="git-compare-outline" title="Gut-brain" sub="Stress, mood, sleep and water against your symptoms" onPress={() => router.push('/gut-brain')} />
        <LinkRow icon="leaf-outline" title="Nutrients" sub="Estimated intake against ICMR-NIN and WHO references" onPress={() => router.push('/nutrients')} last />
      </LinkGroup>
      <Disclaimer />
    </Screen>
  );
}
