import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { Loading } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { useTheme } from '../src/lib/theme';

// The first screen decides where to go: the welcome page, the profile setup or the app itself.
export default function Index() {
  const { status, user } = useAuth();
  const { c } = useTheme();
  if (status === 'loading') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: c.bg }}>
        <Loading label="Connecting to GutGenome. The server can take up to a minute to wake up." />
      </View>
    );
  }
  if (status === 'signed-out') return <Redirect href="/welcome" />;
  return <Redirect href={user?.settings?.onboardingComplete || user?.isDemo ? '/(tabs)' : '/onboarding'} />;
}
