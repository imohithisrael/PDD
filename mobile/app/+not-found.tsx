import { useRouter } from 'expo-router';
import { Btn, EmptyState, Screen } from '../src/components/ui';

export default function NotFound() {
  const router = useRouter();
  return (
    <Screen title="Not found">
      <EmptyState title="This screen does not exist" picture="other" action={<Btn label="Go to Today" onPress={() => router.replace('/')} />} />
    </Screen>
  );
}
