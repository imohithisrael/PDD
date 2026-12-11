import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Btn, Field, Input, Note, Screen, SwitchRow, T } from '../src/components/ui';
import { errorMessage } from '../src/lib/api';
import { useAuth } from '../src/lib/auth';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Same password rule as the API, so most mistakes are caught before anything is sent.
function passwordProblem(p: string) {
  if (p.length < 8) return 'Use at least 8 characters';
  if (!/[A-Za-z]/.test(p)) return 'Include at least one letter';
  if (!/[0-9]/.test(p)) return 'Include at least one number';
  return undefined;
}

export default function Register() {
  const { register } = useAuth();
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const next = {
      name: name.trim() ? undefined : 'Enter your name',
      email: EMAIL.test(email.trim()) ? undefined : 'Enter a valid email',
      password: passwordProblem(password),
      agree: agree ? undefined : 'Please read and accept the terms',
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setError('');
    setBusy(true);
    try {
      await register(name.trim(), email.trim(), password);
      router.replace('/onboarding');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Create your account" intro="Free, and your records stay private to you.">
      <Field label="Name" error={errors.name}><Input value={name} onChangeText={setName} autoComplete="name" accessibilityLabel="Name" invalid={!!errors.name} /></Field>
      <Field label="Email" error={errors.email}>
        <Input value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" accessibilityLabel="Email" invalid={!!errors.email} />
      </Field>
      <Field label="Password" error={errors.password} hint="At least 8 characters, with a letter and a number.">
        <Input value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" accessibilityLabel="Password" invalid={!!errors.password} />
      </Field>
      <SwitchRow label="I understand GutGenome is an educational tracker, not medical advice, and I accept the terms and privacy policy." value={agree} onChange={setAgree} />
      {errors.agree ? <T tone="danger" size={13}>{errors.agree}</T> : null}
      <Btn label="Read the terms" variant="ghost" small onPress={() => router.push('/terms')} style={{ alignSelf: 'flex-start' }} />
      {error ? <Note tone="danger" style={{ marginVertical: 12 }}>{error}</Note> : null}
      <Btn label={busy ? 'Creating account' : 'Create account'} busy={busy} onPress={submit} style={{ marginTop: 12 }} />
      <Btn label="Already have an account? Sign in" variant="ghost" onPress={() => router.replace('/login')} style={{ marginTop: 6 }} />
    </Screen>
  );
}
