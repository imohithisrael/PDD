import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Download, LogOut } from 'lucide-react';
import { platformHint, useInstallPrompt } from '../../utils/install';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { PageHeader, Section } from '../../components/common/PageHeader';
import { Field, Segmented } from '../../components/forms/Field';
import { useAuth } from '../../context/AuthContext';
import { DataTransfer } from '../../features/dataTransfer';
import { useTheme, type ThemeChoice } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { useRefreshAfterChange } from '../../hooks/useData';
import { del, errorMessage, get, put } from '../../services/api';

const str = (v: unknown) => (v == null ? '' : String(v));
const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v));

export default function Settings() {
  const { user, preferences, reload, logout, logoutEverywhere } = useAuth();
  const { setTheme } = useTheme();
  const { notify } = useToast();
  const refresh = useRefreshAfterChange();
  const navigate = useNavigate();
  const body = useQuery({ queryKey: ['body'], queryFn: () => get('/body') });

  const [p, setP] = useState({ name: '', age: '', heightCm: '', weightKg: '', activityLevel: '', dietType: 'no-preference', goals: '', breakfast: '', lunch: '', dinner: '', timezone: '', language: 'en' });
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
      breakfast: user.preferences?.mealSchedule?.breakfast ?? '', lunch: user.preferences?.mealSchedule?.lunch ?? '', dinner: user.preferences?.mealSchedule?.dinner ?? '',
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
    onError: (e) => notify(e instanceof Error && !('response' in e) ? e.message : errorMessage(e), 'error'),
  });
  const savePrefs = useMutation({
    mutationFn: () => put('/users/preferences', { theme: prefs.theme, units: prefs.units, dashboardPreferences: { hydrationGoalMl: Number(prefs.hydrationGoalMl), defaultRangeDays: prefs.defaultRangeDays }, notificationPreferences: { mealReminders: prefs.mealReminders, hydrationReminders: prefs.hydrationReminders, weeklySummary: prefs.weeklySummary } }),
    onSuccess: async () => { setTheme(prefs.theme); notify('Preferences updated'); await reload(); refresh(); },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  const deleteAccount = useMutation({
    mutationFn: () => del('/users/account', isSandbox ? {} : { password }),
    // Leave the private pages before ending the session, or the sign-in guard sends the user to /login.
    // React Router applies navigation as a transition, so give it a moment to land first.
    onSuccess: async () => {
      navigate('/', { replace: true });
      notify(isSandbox ? 'Demo ended and deleted' : 'Your account and all records were deleted');
      await new Promise((r) => setTimeout(r, 150));
      await logout();
    },
    onError: (e) => notify(errorMessage(e), 'error'),
  });
  const set = (patch: Partial<typeof p>) => setP((x) => ({ ...x, ...patch }));

  return (
    <>
      <PageHeader title="Profile and settings" />
      <div className="grid gap-10 lg:grid-cols-2">
        <form onSubmit={(e) => { e.preventDefault(); saveProfile.mutate(); }}>
          <Section title="Profile">
            <div className="space-y-4">
              <Field label="Name" htmlFor="s-name"><input id="s-name" className="input" value={p.name} onChange={(e) => set({ name: e.target.value })} required /></Field>
              <p className="text-sm text-muted">Email: {user?.email}</p>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Age" htmlFor="s-age"><input id="s-age" inputMode="numeric" className="input" value={p.age} onChange={(e) => set({ age: e.target.value })} /></Field>
                <Field label="Height (cm)" htmlFor="s-h"><input id="s-h" inputMode="decimal" className="input" value={p.heightCm} onChange={(e) => set({ heightCm: e.target.value })} /></Field>
                <Field label="Weight (kg)" htmlFor="s-w"><input id="s-w" inputMode="decimal" className="input" value={p.weightKg} onChange={(e) => set({ weightKg: e.target.value })} /></Field>
              </div>
              {body.data?.bmi != null && <p className="text-sm">BMI {body.data.bmi}: {body.data.band} by WHO cut-offs, {body.data.asianBand.toLowerCase()} by the lower Asian cut-offs. <span className="text-muted">{body.data.note}</span></p>}
              <Field label="Activity"><Segmented label="Activity level" value={p.activityLevel} onChange={(v) => set({ activityLevel: v })} options={[{ value: 'sedentary', label: 'Mostly sitting' }, { value: 'light', label: 'Light' }, { value: 'moderate', label: 'Moderate' }, { value: 'active', label: 'Very active' }]} /></Field>
              <Field label="Diet type" htmlFor="s-diet">
                <select id="s-diet" className="input" value={p.dietType} onChange={(e) => set({ dietType: e.target.value })}>
                  {['vegetarian', 'eggetarian', 'non-vegetarian', 'vegan', 'jain', 'no-preference'].map((d) => <option key={d} value={d}>{d.replace('-', ' ')}</option>)}
                </select>
              </Field>
              <Field label="Goals" htmlFor="s-goals" hint="Separate with commas."><input id="s-goals" className="input" value={p.goals} onChange={(e) => set({ goals: e.target.value })} /></Field>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Breakfast" htmlFor="s-b"><input id="s-b" type="time" className="input" value={p.breakfast} onChange={(e) => set({ breakfast: e.target.value })} /></Field>
                <Field label="Lunch" htmlFor="s-l"><input id="s-l" type="time" className="input" value={p.lunch} onChange={(e) => set({ lunch: e.target.value })} /></Field>
                <Field label="Dinner" htmlFor="s-d"><input id="s-d" type="time" className="input" value={p.dinner} onChange={(e) => set({ dinner: e.target.value })} /></Field>
              </div>
              <Field label="Time zone" htmlFor="s-tz"><input id="s-tz" className="input" value={p.timezone} onChange={(e) => set({ timezone: e.target.value })} /></Field>
              <Field label="Extra food names"><Segmented label="Food name language" value={p.language} onChange={(v) => set({ language: v })} options={[{ value: 'en', label: 'None' }, { value: 'ta', label: 'Tamil' }, { value: 'hi', label: 'Hindi' }]} /></Field>
              <button className="btn-primary" disabled={saveProfile.isPending}>{saveProfile.isPending ? 'Saving' : 'Save profile'}</button>
            </div>
          </Section>
        </form>

        <div>
          <form onSubmit={(e) => { e.preventDefault(); savePrefs.mutate(); }}>
            <Section title="Preferences">
              <div className="space-y-4">
                <Field label="Theme"><Segmented label="Theme" value={prefs.theme} onChange={(v) => setPrefs({ ...prefs, theme: v })} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'Match system' }]} /></Field>
                <Field label="Water units"><Segmented label="Water units" value={prefs.units} onChange={(v) => setPrefs({ ...prefs, units: v })} options={[{ value: 'ml', label: 'Millilitres' }, { value: 'l', label: 'Litres' }]} /></Field>
                <Field label="Daily water goal (ml)" htmlFor="s-goal" hint={body.data?.suggestedWaterMl ? `A starting point from your weight and activity: ${body.data.suggestedWaterMl} ml.` : '500 to 8000 ml.'}>
                  <input id="s-goal" inputMode="numeric" className="input w-36" value={prefs.hydrationGoalMl} onChange={(e) => setPrefs({ ...prefs, hydrationGoalMl: e.target.value.replace(/\D/g, '') })} />
                </Field>
                <Field label="Default dashboard range" htmlFor="s-range">
                  <select id="s-range" className="input w-40" value={prefs.defaultRangeDays} onChange={(e) => setPrefs({ ...prefs, defaultRangeDays: Number(e.target.value) })}>{[7, 14, 30, 90].map((d) => <option key={d} value={d}>{d} days</option>)}</select>
                </Field>
                <fieldset className="space-y-2 text-sm">
                  <legend className="label">In-app reminders</legend>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={prefs.hydrationReminders} onChange={(e) => setPrefs({ ...prefs, hydrationReminders: e.target.checked })} /> Water schedule reminders</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={prefs.mealReminders} onChange={(e) => setPrefs({ ...prefs, mealReminders: e.target.checked })} /> Meal logging reminders</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={prefs.weeklySummary} onChange={(e) => setPrefs({ ...prefs, weeklySummary: e.target.checked })} /> Weekly summary reminder</label>
                  <p className="hint">Reminders show in the bell menu. GutGenome does not send email or push notifications.</p>
                </fieldset>
                <button className="btn-primary" disabled={savePrefs.isPending}>{savePrefs.isPending ? 'Saving' : 'Save preferences'}</button>
              </div>
            </Section>
          </form>
          <Section title="Your data">
            <DataTransfer />
          </Section>
          <Section title="Use it as an app">
            <InstallHelp />
          </Section>
          <Section title="Sessions">
            <p className="text-sm text-muted">Signs this account out on every phone and computer, including this one. Use it if you signed in on a shared device and forgot to sign out.</p>
            <button className="btn-quiet mt-3" onClick={() => setEverywhereOpen(true)}><LogOut className="h-4 w-4" /> Sign out everywhere</button>
          </Section>
          {user?.demoKind === 'shared' ? (
            <Section title="Delete account">
              <p className="text-sm text-muted">This is the shared demo account, so it cannot be deleted. It is rebuilt with fresh synthetic records once a day.</p>
            </Section>
          ) : (
            <Section title={isSandbox ? 'End the demo' : 'Delete account'}>
              <p className="text-sm text-muted">{isSandbox ? 'Ending the demo deletes this synthetic account and its records now, instead of waiting for it to expire.' : 'Deleting your account removes your profile and every record linked to it, straight away.'}</p>
              <button className="btn-danger mt-3" onClick={() => setDeleteOpen(true)}>{isSandbox ? 'End the demo now' : 'Delete account'}</button>
            </Section>
          )}
        </div>
      </div>
      {isSandbox ? (
        <ConfirmDialog open={deleteOpen} title="End the demo?" confirmLabel="End the demo" onCancel={() => setDeleteOpen(false)} onConfirm={() => deleteAccount.mutate()} busy={deleteAccount.isPending}>
          <p>The demo account and its synthetic records are deleted now. You can start a new demo from the home page at any time.</p>
        </ConfirmDialog>
      ) : (
        <ConfirmDialog open={deleteOpen} title="Delete your account and all records?" confirmLabel="Delete everything" onCancel={() => { setDeleteOpen(false); setPassword(''); }} onConfirm={() => password && deleteAccount.mutate()} busy={deleteAccount.isPending}>
          <p>This cannot be undone. Enter your password to confirm.</p>
          <input type="password" className="input mt-3" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Password" autoComplete="current-password" />
        </ConfirmDialog>
      )}
      <ConfirmDialog open={everywhereOpen} title="Sign out on every device?" confirmLabel="Sign out everywhere" onCancel={() => setEverywhereOpen(false)} onConfirm={async () => {
        setEverywhereOpen(false);
        navigate('/login', { replace: true });
        await new Promise((r) => setTimeout(r, 150));
        await logoutEverywhere();
        notify('Signed out on every device');
      }}>
        <p>Every session for this account ends now, here and on other devices. You can sign in again straight away.</p>
      </ConfirmDialog>
    </>
  );
}

// How to install GutGenome on this device. Browsers that support it get a one-tap button; the rest get
// the menu steps for that kind of device.
function InstallHelp() {
  const { canInstall, installed, install } = useInstallPrompt();
  if (installed) return <p className="text-sm text-muted">GutGenome is installed on this device and is running as an app.</p>;
  const steps = {
    ios: 'On iPhone or iPad, open this site in Safari, tap the Share button, then "Add to Home Screen".',
    android: 'On Android, open this site in Chrome, tap the three-dot menu, then "Install app" or "Add to Home screen".',
    desktop: 'On a laptop, open this site in Chrome or Edge and click the install icon at the right end of the address bar.',
  }[platformHint()];
  return (
    <div className="space-y-3 text-sm text-muted">
      <p>Install GutGenome to get its own icon and a full-screen window, on a phone or a laptop. It uses the same account and records as the website.</p>
      {canInstall ? (
        <button className="btn-quiet" onClick={() => void install()}><Download className="h-4 w-4" /> Install app</button>
      ) : (
        <p>{steps}</p>
      )}
    </div>
  );
}
