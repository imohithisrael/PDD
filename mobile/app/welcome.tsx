import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FoodImage } from '../src/components/FoodImage';
import { Logo } from '../src/components/Logo';
import { Btn, LinkGroup, LinkRow, Note, T } from '../src/components/ui';
import { errorMessage } from '../src/lib/api';
import { useAuth } from '../src/lib/auth';
import { useTheme } from '../src/lib/theme';
import { useToast } from '../src/lib/toast';

const PLATE = ['idli', 'sambar', 'coconut-chutney', 'masala-chai', 'ragi-dosa', 'curd-rice', 'banana', 'buttermilk', 'veg-pulao'];

export default function Welcome() {
  const { c } = useTheme();
  const router = useRouter();
  const { startDemo } = useAuth();
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const { width } = useWindowDimensions();
  // Three pictures a row, sized to the screen (capped on tablets).
  const tile = Math.min(110, Math.floor((Math.min(width, 520) - 40 - 16) / 3));
  const demo = async () => {
    setBusy(true);
    try {
      await startDemo();
      notify('Demo ready. Everything here is synthetic data you can change freely');
      router.replace('/(tabs)');
    } catch (e) {
      notify(errorMessage(e, 'The demo could not be started. Try again in a minute.'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <Logo />
        <T size={30} weight="700" style={{ marginTop: 28, lineHeight: 36 }}>Find out which foods sit well with you.</T>
        <T tone="muted" size={16} style={{ marginTop: 12 }}>
          Log idli, sambar, curd rice and the rest of your day. GutGenome looks through your own records and shows which meals tend to come before bloating, acidity or a bad night.
        </T>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 22 }} accessible={false}>
          {PLATE.map((id) => <FoodImage key={id} food={{ id, category: 'other' }} size={tile} />)}
        </View>

        <View style={{ gap: 10, marginTop: 26 }}>
          <Btn label={busy ? 'Setting up your demo' : 'Try the demo'} icon="play-circle-outline" busy={busy} onPress={demo} />
          <T tone="muted" size={13}>The demo opens a private copy of 90 days of synthetic records. No sign-up, and it deletes itself after a day.</T>
          <Btn label="Sign in" variant="quiet" onPress={() => router.push('/login')} style={{ marginTop: 8 }} />
          <Btn label="Create a free account" variant="ghost" onPress={() => router.push('/register')} />
        </View>

        <Note style={{ marginTop: 24 }}>
          <T tone="muted" size={13}>An undergraduate bioinformatics project. It tracks and explains patterns. It does not diagnose.</T>
        </Note>

        <View style={{ marginTop: 24 }}>
          <LinkGroup>
            <LinkRow icon="information-circle-outline" title="About GutGenome" onPress={() => router.push('/about')} />
            <LinkRow icon="shield-checkmark-outline" title="Privacy" onPress={() => router.push('/privacy')} />
            <LinkRow icon="document-text-outline" title="Terms" onPress={() => router.push('/terms')} last />
          </LinkGroup>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
