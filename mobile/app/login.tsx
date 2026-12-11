import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Btn, Field, Input, Note, Screen, T } from '../src/components/ui';
import { errorMessage } from '../src/lib/api';
import { useAuth } from '../src/lib/auth';
import { useToast } from '../src/lib/toast';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Login() {
  const { login, startDemo } = useAuth();
  const router = useRouter();
  const { notify } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  const submit = async () => {
    const next = { email: EMAIL.test(email.trim()) ? undefined : 'Enter a valid email', password: password ? undefined : 'Enter your password' };
    setErrors(next);
    if (next.email || next.password) return;
    setError('');
    setBusy(true);
    try {
      const user = await login(email.trim(), password);
      notify(`Welcome back, ${user.name.split(' ')[0]}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const demo = async () => {
    setDemoBusy(true);
    try {
      await startDemo();
      router.replace('/(tabs)');
    } catch (e) {
      notify(errorMessage(e), 'error');
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <Screen title="Sign in">
      <Field label="Email" error={errors.email}>
        <Input value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" accessibilityLabel="Email" invalid={!!errors.email} />
      </Field>
      <Field label="Password" error={errors.password}>
        <Input value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="current-password" textContentType="password" accessibilityLabel="Password" invalid={!!errors.password} onSubmitEditing={submit} />
      </Field>
      {error ? <Note tone="danger" style={{ marginBottom: 14 }}>{error}</Note> : null}
      <Btn label={busy ? 'Signing in' : 'Sign in'} busy={busy} onPress={submit} />
      <Btn label="Forgot your password?" variant="ghost" onPress={() => router.push('/forgot-password')} style={{ marginTop: 6 }} />
      <Btn label="No account yet? Create one" variant="ghost" onPress={() => router.replace('/register')} />

      <Note style={{ marginTop: 22 }}>
        <T size={14} weight="600">Just looking around?</T>
        <T tone="muted" size={13} style={{ marginTop: 2 }}>Open a private demo filled with 90 days of synthetic records. No sign-up needed, and it deletes itself after a day.</T>
        <Btn label={demoBusy ? 'Setting up your demo' : 'Try the demo'} variant="quiet" busy={demoBusy} onPress={demo} style={{ marginTop: 10 }} />
      </Note>
    </Screen>
  );
}
