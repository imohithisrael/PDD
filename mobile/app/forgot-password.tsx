import { useState } from 'react';
import { Btn, Field, Input, Note, Screen, T } from '../src/components/ui';
import { errorMessage, post } from '../src/lib/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid email');
    setError('');
    setBusy(true);
    try {
      setDone((await post('/auth/forgot-password', { email: email.trim() })).message);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen title="Reset your password" intro="Enter your account email and a reset link will be prepared.">
      {done ? (
        <>
          <Note tone="good">{done}</Note>
          <T tone="muted" size={13} style={{ marginTop: 12 }}>Open the link from the email in your phone's browser to choose a new password, then sign in here again.</T>
        </>
      ) : (
        <>
          <Field label="Email" error={error}><Input value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" accessibilityLabel="Email" /></Field>
          <Btn label="Send reset link" busy={busy} onPress={submit} />
        </>
      )}
    </Screen>
  );
}
