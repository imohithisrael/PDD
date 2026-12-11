import { useMutation, useQuery } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { DateField } from '../src/components/DateField';
import { Btn, Confirm, Field, Input, Note, Panel, Row, Screen, Section, Segmented, Select, SwitchRow, T } from '../src/components/ui';
import { api, del, downloadAndShare, errorMessage, get, put } from '../src/lib/api';
import { useAuth } from '../src/lib/auth';
import { useRefreshAfterChange } from '../src/lib/data';
import { clock, timeToDate } from '../src/lib/format';
import { useTheme, type ThemeChoice } from '../src/lib/theme';
import { useToast } from '../src/lib/toast';

const str = (v: unknown) => (v == null ? '' : String(v));
const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v));
const DIETS = ['vegetarian', 'eggetarian', 'non-vegetarian', 'vegan', 'jain', 'no-preference'];
const KINDS = [
  { kind: 'water', label: 'Water', columns: 'date, amount_ml' },
  { kind: 'sleep', label: 'Sleep', columns: 'date, hours, quality (1-5)' },
  { kind: 'mood', label: 'Mood and stress', columns: 'date, mood (1-5), stress (1-10)' },
  { kind: 'symptoms', label: 'Symptoms', columns: 'date, symptom, severity (1-10)' },
];

// CSV import of older records, and a full JSON export of everything stored.
function DataTransfer() {
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const [kind, setKind] = useState('water');
  const [file, setFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [rowErrors, setRowErrors] = useState<{ line: number; message: string }[]>([]);
  const [exporting, setExporting] = useState(false);
  const spec = KINDS.find((k) => k.kind === kind)!;

  const pick = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel'], copyToCacheDirectory: true });
    if (!r.canceled && r.assets[0]) { setFile(r.assets[0]); setRowErrors([]); }
  };
  const importFile = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      if (Platform.OS === 'web' && file?.file) form.append('file', file.file);
      else form.append('file', { uri: file!.uri, name: file!.name || 'records.csv', type: file!.mimeType || 'text/csv' } as unknown as Blob);
      const r = await api.post(`/data/import/${kind}`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      return r.data as { message: string };
    },
    onSuccess: (r) => { notify(r.message); setFile(null); setRowErrors([]); refresh(); },
    onError: (e: any) => {
      const details = e?.response?.data?.error?.details;
      setRowErrors(Array.isArray(details) ? details : []);
      notify(errorMessage(e, 'The import failed'), 'error');
    },
  });
  const exportAll = async () => {
    setExporting(true);
    try {
      await downloadAndShare('/data/export/all', 'gutgenome-export.json');
    } catch (e) {
      notify(errorMessage(e, 'The export failed. Try again.'), 'error');
    } finally {
      setExporting(false);
    }
  };
  return (
    <View>
      <T size={15} weight="600">Import older records from a CSV file</T>
      <T tone="muted" size={13} style={{ marginTop: 4, marginBottom: 10 }}>Useful if you kept a diary in Excel or another app. The whole file is checked first. If any row has a problem, nothing is imported and the rows to fix are listed.</T>
      <Field label="What the file contains"><Select label="What the file contains" value={kind} onChange={(v) => { setKind(v); setRowErrors([]); }} options={KINDS.map((k) => ({ value: k.kind, label: k.label }))} /></Field>
      <T tone="muted" size={12}>Columns: {spec.columns}. Dates look like 2026-11-20 or 2026-11-20 08:30. Up to 1000 rows and 256 KB.</T>
      <Row wrap style={{ marginTop: 10 }}>
        <Btn small variant="quiet" icon="document-outline" label={file ? file.name : 'Choose a CSV file'} onPress={pick} />
        <Btn small variant="ghost" label="Get a sample file" onPress={() => downloadAndShare(`/data/import/template/${kind}`).catch((e) => notify(errorMessage(e), 'error'))} />
      </Row>
      <Btn icon="cloud-upload-outline" label={importFile.isPending ? 'Importing' : 'Import file'} disabled={!file} busy={importFile.isPending} onPress={() => importFile.mutate()} style={{ marginTop: 10, alignSelf: 'flex-start' }} />
      {rowErrors.length > 0 && (
        <Note tone="danger" style={{ marginTop: 10 }}>
          <T size={14} weight="600">Rows to fix</T>
          {rowErrors.map((r) => <T key={`${r.line}-${r.message}`} tone="muted" size={13}>Line {r.line}: {r.message}</T>)}
        </Note>
      )}
      <View style={{ height: 1, marginVertical: 18 }} />
      <T size={15} weight="600">Download everything</T>
      <T tone="muted" size={13} style={{ marginTop: 4 }}>One JSON file with your profile, every record, saved foods, gut scores and predictions. Single record types can also be downloaded as CSV from Reports.</T>
      <Btn variant="quiet" icon="download-outline" label={exporting ? 'Preparing' : 'Download my data (JSON)'} busy={exporting} onPress={exportAll} style={{ marginTop: 10, alignSelf: 'flex-start' }} />
    </View>
  );
}

export default function Settings() {
  const router = useRouter();
  const { user, preferences, reload, logout, logoutEverywhere } = useAuth();
  const { setChoice } = useTheme();
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const body = useQuery({ queryKey: ['body'], queryFn: () => get('/body') });
  const [p, setP] = useState({ name: '', age: '', heightCm: '', weightKg: '', activityLevel: '', dietType: 'no-preference', goals: '', breakfast: '08:00', lunch: '13:00', dinner: '20:00', timezone: '', language: 'en' });
  const [prefs, setPrefs] = useState({ theme: 'system' as ThemeChoice, units: 'ml' as 'ml' | 'l', hydrationGoalMl: '2500', defaultRangeDays: 7, mealReminders: false, hydrationReminders: false, weeklySummary: true });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [everywhereOpen, setEverywhereOpen] = useState(false);
  const [password, setPassword] = useState('');
  const isSandbox = user?.demoKind === 'sandbox';

  useEffect(() => {
    if (!user) return;
    setP({
      name: user.name, age: str(user.age), heightCm: str(user.body?.heightCm), weightKg: str(user.body?.weightKg), activityLevel: user.body?.activityLevel ?? '',
      dietType: user.dietaryProfile?.dietType ?? 'no-preference', goals: (user.dietaryProfile?.goals ?? []).join(', '),
      breakfast: user.preferences?.mealSchedule?.breakfast || '08:00', lunch: user.preferences?.mealSchedule?.lunch || '13:00', dinner: user.preferences?.mealSchedule?.dinner || '20:00',
      timezone: user.preferences?.timezone ?? 'Asia/Kolkata', language: user.preferences?.language ?? 'en',
    });
  }, [user]);
  useEffect(() => {
    if (!preferences) return;
    setPrefs({ theme: preferences.theme, units: preferences.units, hydrationGoalMl: String(preferences.dashboardPreferences.hydrationGoalMl), defaultRangeDays: preferences.dashboardPreferences.defaultRangeDays, ...preferences.notificationPreferences });
  }, [preferences]);

  const saveProfile = useMutation({
    mutationFn: () => {
      const age = numOrNull(p.age), h = numOrNull(p.heightCm), w = numOrNull(p.weightKg);
      if ([age, h, w].some((v) => v != null && Number.isNaN(v))) throw new Error('Age, height and weight must be numbers');
      return put('/users/profile', {
        name: p.name.trim(), age, body: { heightCm: h, weightKg: w, activityLevel: p.activityLevel || null },
        dietaryProfile: { dietType: p.dietType, goals: p.goals.split(',').map((g) => g.trim()).filter(Boolean) },
        preferences: { mealSchedule: { breakfast: p.breakfast, lunch: p.lunch, dinner: p.dinner }, timezone: p.timezone, language: p.language },
      });
    },
    onSuccess: async () => { notify('Profile updated'); await reload(); refresh(); },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  const savePrefs = useMutation({
    mutationFn: () => put('/users/preferences', { theme: prefs.theme, units: prefs.units, dashboardPreferences: { hydrationGoalMl: Number(prefs.hydrationGoalMl), defaultRangeDays: prefs.defaultRangeDays }, notificationPreferences: { mealReminders: prefs.mealReminders, hydrationReminders: prefs.hydrationReminders, weeklySummary: prefs.weeklySummary } }),
    onSuccess: async () => { setChoice(prefs.theme); notify('Preferences updated'); await reload(); refresh(); },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  const deleteAccount = useMutation({
    mutationFn: () => del('/users/account', isSandbox ? {} : { password }),
    onSuccess: async () => {
      notify(isSandbox ? 'Demo ended and deleted' : 'Your account and all records were deleted');
      setDeleteOpen(false);
      await logout();
      router.replace('/welcome');
    },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  const set = (patch: Partial<typeof p>) => setP((x) => ({ ...x, ...patch }));
  const b: any = body.data;

  return (
    <Screen title="Profile and settings">
      <Section title="Profile" style={{ marginTop: 0 }}>
        <Field label="Name"><Input value={p.name} onChangeText={(v) => set({ name: v })} accessibilityLabel="Name" /></Field>
        <T tone="muted" size={13} style={{ marginBottom: 14 }}>Email: {user?.email}</T>
        <Row gap={10}>
          <Field label="Age" style={{ flex: 1 }}><Input keyboardType="number-pad" value={p.age} onChangeText={(v) => set({ age: v })} accessibilityLabel="Age" /></Field>
          <Field label="Height (cm)" style={{ flex: 1 }}><Input keyboardType="decimal-pad" value={p.heightCm} onChangeText={(v) => set({ heightCm: v })} accessibilityLabel="Height in cm" /></Field>
          <Field label="Weight (kg)" style={{ flex: 1 }}><Input keyboardType="decimal-pad" value={p.weightKg} onChangeText={(v) => set({ weightKg: v })} accessibilityLabel="Weight in kg" /></Field>
        </Row>
        {b?.bmi != null && <T size={13} style={{ marginBottom: 14 }}>BMI {b.bmi}: {b.band} by WHO cut-offs, {String(b.asianBand).toLowerCase()} by the lower Asian cut-offs. <T tone="muted" size={13}>{b.note}</T></T>}
        <Field label="Activity"><Segmented label="Activity level" value={p.activityLevel} onChange={(v) => set({ activityLevel: v })} options={[{ value: 'sedentary', label: 'Mostly sitting' }, { value: 'light', label: 'Light' }, { value: 'moderate', label: 'Moderate' }, { value: 'active', label: 'Very active' }]} /></Field>
        <Field label="Diet type"><Select label="Diet type" value={p.dietType} onChange={(v) => set({ dietType: v })} options={DIETS.map((d) => ({ value: d, label: d.replace('-', ' ').replace(/^./, (x) => x.toUpperCase()) }))} /></Field>
        <Field label="Goals" hint="Separate with commas."><Input value={p.goals} onChangeText={(v) => set({ goals: v })} accessibilityLabel="Goals" /></Field>
        <Row gap={10}>
          {(['breakfast', 'lunch', 'dinner'] as const).map((k) => (
            <Field key={k} label={k[0].toUpperCase() + k.slice(1)} style={{ flex: 1 }}>
              <DateField label={k} mode="time" value={timeToDate(p[k])} onChange={(d) => set({ [k]: clock(d) })} />
            </Field>
          ))}
        </Row>
        <Field label="Time zone"><Input value={p.timezone} onChangeText={(v) => set({ timezone: v })} accessibilityLabel="Time zone" /></Field>
        <Field label="Extra food names"><Segmented label="Food name language" value={p.language} onChange={(v) => set({ language: v })} options={[{ value: 'en', label: 'None' }, { value: 'ta', label: 'Tamil' }, { value: 'hi', label: 'Hindi' }]} /></Field>
        <Btn label={saveProfile.isPending ? 'Saving' : 'Save profile'} busy={saveProfile.isPending} onPress={() => saveProfile.mutate()} style={{ alignSelf: 'flex-start' }} />
      </Section>

      <Section title="Preferences">
        <Field label="Theme"><Segmented label="Theme" value={prefs.theme} onChange={(v) => setPrefs({ ...prefs, theme: v })} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'Match phone' }]} /></Field>
        <Field label="Water units"><Segmented label="Water units" value={prefs.units} onChange={(v) => setPrefs({ ...prefs, units: v })} options={[{ value: 'ml', label: 'Millilitres' }, { value: 'l', label: 'Litres' }]} /></Field>
        <Field label="Daily water goal (ml)" hint={b?.suggestedWaterMl ? `A starting point from your weight and activity: ${b.suggestedWaterMl} ml.` : '500 to 8000 ml.'}>
          <Input keyboardType="number-pad" value={prefs.hydrationGoalMl} onChangeText={(v) => setPrefs({ ...prefs, hydrationGoalMl: v.replace(/\D/g, '') })} accessibilityLabel="Daily water goal" style={{ width: 140 }} />
        </Field>
        <Field label="Default dashboard range"><Segmented label="Default dashboard range" value={prefs.defaultRangeDays} onChange={(v) => setPrefs({ ...prefs, defaultRangeDays: v })} options={[7, 14, 30, 90].map((d) => ({ value: d, label: `${d} days` }))} /></Field>
        <T size={14} weight="500">In-app reminders</T>
        <SwitchRow label="Water schedule reminders" value={prefs.hydrationReminders} onChange={(v) => setPrefs({ ...prefs, hydrationReminders: v })} />
        <SwitchRow label="Meal logging reminders" value={prefs.mealReminders} onChange={(v) => setPrefs({ ...prefs, mealReminders: v })} />
        <SwitchRow label="Weekly summary reminder" value={prefs.weeklySummary} onChange={(v) => setPrefs({ ...prefs, weeklySummary: v })} hint="Reminders show on the Today tab. GutGenome does not send email or push notifications." />
        <Btn label={savePrefs.isPending ? 'Saving' : 'Save preferences'} busy={savePrefs.isPending} onPress={() => savePrefs.mutate()} style={{ alignSelf: 'flex-start', marginTop: 8 }} />
      </Section>

      <Section title="Your data"><Panel><DataTransfer /></Panel></Section>

      <Section title="Sessions">
        <T tone="muted" size={13}>Signs this account out on every phone and computer, including this one. Use it if you signed in on a shared device and forgot to sign out.</T>
        <Btn variant="quiet" icon="log-out-outline" label="Sign out everywhere" onPress={() => setEverywhereOpen(true)} style={{ alignSelf: 'flex-start', marginTop: 10 }} />
      </Section>

      {user?.demoKind === 'shared' ? (
        <Section title="Delete account"><T tone="muted" size={13}>This is the shared demo account, so it cannot be deleted. It is rebuilt with fresh synthetic records once a day.</T></Section>
      ) : (
        <Section title={isSandbox ? 'End the demo' : 'Delete account'}>
          <T tone="muted" size={13}>{isSandbox ? 'Ending the demo deletes this synthetic account and its records now, instead of waiting for it to expire.' : 'Deleting your account removes your profile and every record linked to it, straight away.'}</T>
          <Btn variant="danger" label={isSandbox ? 'End the demo now' : 'Delete account'} onPress={() => setDeleteOpen(true)} style={{ alignSelf: 'flex-start', marginTop: 10 }} />
        </Section>
      )}

      {isSandbox ? (
        <Confirm open={deleteOpen} title="End the demo?" confirmLabel="End the demo" onCancel={() => setDeleteOpen(false)} onConfirm={() => deleteAccount.mutate()} busy={deleteAccount.isPending}>
          The demo account and its synthetic records are deleted now. You can start a new demo from the welcome screen at any time.
        </Confirm>
      ) : (
        <Confirm open={deleteOpen} title="Delete your account and all records?" confirmLabel="Delete everything" onCancel={() => { setDeleteOpen(false); setPassword(''); }} onConfirm={() => password && deleteAccount.mutate()} busy={deleteAccount.isPending}>
          <T tone="muted" size={14}>This cannot be undone. Enter your password to confirm.</T>
          <Input secureTextEntry autoCapitalize="none" autoCorrect={false} value={password} onChangeText={setPassword} accessibilityLabel="Password" autoComplete="current-password" style={{ marginTop: 10 }} />
        </Confirm>
      )}
      <Confirm open={everywhereOpen} title="Sign out on every device?" confirmLabel="Sign out everywhere" danger={false} onCancel={() => setEverywhereOpen(false)}
        onConfirm={async () => { setEverywhereOpen(false); await logoutEverywhere(); notify('Signed out on every device'); router.replace('/welcome'); }}>
        Every session for this account ends now, here and on other devices. You can sign in again straight away.
      </Confirm>
    </Screen>
  );
}
