import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Confirm, LinkGroup, LinkRow, Screen, Section, T } from '../../src/components/ui';
import { API_URL } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth';

export default function More() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  return (
    <Screen title="More">
      <T size={17} weight="600">{user?.name}</T>
      <T tone="muted" size={13}>{user?.email}</T>
      <Section title="Records">
        <LinkGroup>
          <LinkRow icon="document-text-outline" title="Reports" sub="PDF and CSV files built from your records" onPress={() => router.push('/reports')} />
          <LinkRow icon="clipboard-outline" title="Model card" sub="How every score and prediction is made" onPress={() => router.push('/model-card')} />
          <LinkRow icon="settings-outline" title="Profile and settings" sub="Profile, preferences, your data, sessions" onPress={() => router.push('/settings')} last />
        </LinkGroup>
      </Section>
      <Section title="About">
        <LinkGroup>
          <LinkRow icon="information-circle-outline" title="About GutGenome" onPress={() => router.push('/about')} />
          <LinkRow icon="shield-checkmark-outline" title="Privacy" onPress={() => router.push('/privacy')} />
          <LinkRow icon="document-outline" title="Terms" onPress={() => router.push('/terms')} last />
        </LinkGroup>
      </Section>
      <Section title="Account">
        <LinkGroup>
          <LinkRow icon="log-out-outline" title="Sign out" tone="danger" onPress={() => setSigningOut(true)} last />
        </LinkGroup>
      </Section>
      <T tone="muted" size={11} style={{ marginTop: 24 }}>Connected to {API_URL.replace(/\/api\/v1$/, '')}</T>
      <Confirm open={signingOut} title="Sign out?" confirmLabel="Sign out" danger={false} onCancel={() => setSigningOut(false)}
        onConfirm={async () => { setSigningOut(false); await logout(); router.replace('/welcome'); }}>
        Your records stay saved. Sign in again any time.
      </Confirm>
    </Screen>
  );
}
