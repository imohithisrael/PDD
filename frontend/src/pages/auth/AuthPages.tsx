import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { FoodImage } from '../../components/common/FoodImage';
import { usePageTitle } from '../../components/common/PageHeader';
import { TryDemoButton } from '../../components/common/TryDemoButton';
import { Field } from '../../components/forms/Field';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMessage, post } from '../../services/api';

// A plate of everyday dishes beside the form on wider screens. Purely decorative.
const PLATE = ['idli', 'sambar', 'coconut-chutney', 'masala-chai', 'ragi-dosa', 'curd-rice', 'banana', 'buttermilk', 'veg-pulao'];

function Shell({ title, sub, children, foot }: { title: string; sub?: string; children: React.ReactNode; foot?: React.ReactNode }) {
  usePageTitle(title);
  return (
    <div className="mx-auto grid max-w-5xl items-center gap-12 px-4 py-14 lg:grid-cols-[minmax(0,24rem)_1fr]">
      <div className="mx-auto w-full max-w-sm lg:mx-0">
        <h1 className="font-brand text-2xl font-semibold">{title}</h1>
        {sub && <p className="mt-2 text-sm text-muted">{sub}</p>}
        <div className="mt-8">{children}</div>
        {foot && <div className="mt-6 text-sm text-muted">{foot}</div>}
      </div>
      <div className="hidden lg:block" aria-hidden="true">
        <div className="panel mx-auto max-w-md p-6">
          <div className="grid grid-cols-3 gap-3">
            {PLATE.map((id) => <FoodImage key={id} sprite food={{ id, category: 'other' }} size="fill" />)}
          </div>
          <p className="mt-5 text-sm text-muted">Log what you eat in English, Tamil or Hindi. GutGenome looks for the foods that tend to come before your bad days.</p>
        </div>
      </div>
    </div>
  );
}

// Same rules as the API, so most mistakes are caught before a request is sent.
const password = z.string().min(8, 'Use at least 8 characters').regex(/[A-Za-z]/, 'Include at least one letter').regex(/[0-9]/, 'Include at least one number');

const loginSchema = z.object({ email: z.string().trim().email('Enter a valid email'), password: z.string().min(1, 'Enter your password') });
export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: string } };
  const { notify } = useToast();
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });
  const onSubmit = async (v: z.infer<typeof loginSchema>) => {
    setError('');
    try {
      const user = await login(v.email, v.password);
      notify(`Welcome back, ${user.name.split(' ')[0]}`);
      navigate(location.state?.from ?? '/app', { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Shell title="Sign in" foot={<>No account yet? <Link to="/register" className="font-medium text-secondary hover:underline">Create one</Link></>}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="Email" htmlFor="email" error={errors.email?.message}><input id="email" type="email" autoComplete="email" className="input" {...register('email')} /></Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message}><input id="password" type="password" autoComplete="current-password" className="input" {...register('password')} /></Field>
        {error && <p className="field-error" role="alert">{error}</p>}
        <button className="btn-primary w-full" disabled={isSubmitting}>{isSubmitting ? 'Signing in' : 'Sign in'}</button>
        <Link to="/forgot-password" className="block text-center text-sm text-muted hover:text-ink">Forgot your password?</Link>
      </form>
      <div className="mt-6 rounded-md border border-line bg-sunken px-4 py-3">
        <p className="text-sm font-medium text-ink">Just looking around?</p>
        <p className="mt-1 text-xs text-muted">Open a private demo filled with 90 days of synthetic records. No sign-up needed, and it deletes itself after a day.</p>
        <TryDemoButton className="btn-quiet mt-3 w-full" />
        {import.meta.env.VITE_DEMO_EMAIL && (
          <p className="mt-3 text-xs text-muted">Presenting the project? The shared demo login is <span className="font-medium text-ink">{import.meta.env.VITE_DEMO_EMAIL}</span>.</p>
        )}
      </div>
    </Shell>
  );
}

const registerSchema = z.object({ name: z.string().trim().min(1, 'Enter your name').max(80), email: z.string().trim().email('Enter a valid email'), password, agree: z.literal(true, { error: 'Please read and accept the terms' }) });
export function Register() {
  const { register: signUp } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof registerSchema>>({ resolver: zodResolver(registerSchema) });
  const onSubmit = async (v: z.infer<typeof registerSchema>) => {
    setError('');
    try {
      await signUp(v.name, v.email, v.password);
      navigate('/onboarding', { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Shell title="Create your account" sub="Free, and your records stay private to you." foot={<>Already have an account? <Link to="/login" className="font-medium text-secondary hover:underline">Sign in</Link></>}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="Name" htmlFor="name" error={errors.name?.message}><input id="name" autoComplete="name" className="input" {...register('name')} /></Field>
        <Field label="Email" htmlFor="email" error={errors.email?.message}><input id="email" type="email" autoComplete="email" className="input" {...register('email')} /></Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message} hint="At least 8 characters, with a letter and a number."><input id="password" type="password" autoComplete="new-password" className="input" {...register('password')} /></Field>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" {...register('agree')} />
          <span className="text-muted">I understand GutGenome is an educational tracker, not medical advice, and I accept the <Link to="/terms" className="text-secondary hover:underline">terms</Link> and <Link to="/privacy" className="text-secondary hover:underline">privacy policy</Link>.</span>
        </label>
        {errors.agree && <p className="field-error">{errors.agree.message}</p>}
        {error && <p className="field-error" role="alert">{error}</p>}
        <button className="btn-primary w-full" disabled={isSubmitting}>{isSubmitting ? 'Creating account' : 'Create account'}</button>
      </form>
    </Shell>
  );
}

export function ForgotPassword() {
  const [done, setDone] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<{ email: string }>({ resolver: zodResolver(z.object({ email: z.string().trim().email('Enter a valid email') })) });
  const [error, setError] = useState('');
  return (
    <Shell title="Reset your password" sub="Enter your account email and a reset link will be prepared.">
      {done ? (
        <div role="status" className="space-y-3 text-sm">
          <p className="rounded-md border border-good/30 bg-good/10 px-4 py-3">{done}</p>
          <p className="text-muted">This project has no email service yet. When it runs in development mode, the reset link is printed in the API server console.</p>
        </div>
      ) : (
        <form noValidate className="space-y-4" onSubmit={handleSubmit(async (v) => {
          setError('');
          try {
            setDone((await post('/auth/forgot-password', v)).message);
          } catch (e) {
            setError(errorMessage(e));
          }
        })}>
          <Field label="Email" htmlFor="email" error={errors.email?.message}><input id="email" type="email" className="input" {...register('email')} /></Field>
          {error && <p className="field-error" role="alert">{error}</p>}
          <button className="btn-primary w-full" disabled={isSubmitting}>Prepare reset link</button>
        </form>
      )}
    </Shell>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const { notify } = useToast();
  const [error, setError] = useState('');
  const schema = z.object({ password, confirm: z.string() }).refine((v) => v.password === v.confirm, { message: 'Passwords do not match', path: ['confirm'] });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  if (!token) return <Shell title="Reset link missing" sub="Open the full link from the reset message, or ask for a new one."><Link to="/forgot-password" className="btn-primary">Ask for a new link</Link></Shell>;
  return (
    <Shell title="Choose a new password">
      <form noValidate className="space-y-4" onSubmit={handleSubmit(async (v) => {
        setError('');
        try {
          await post('/auth/reset-password', { token, password: v.password });
          notify('Password updated. Sign in with your new password');
          navigate('/login');
        } catch (e) {
          setError(errorMessage(e));
        }
      })}>
        <Field label="New password" htmlFor="pw" error={errors.password?.message}><input id="pw" type="password" autoComplete="new-password" className="input" {...register('password')} /></Field>
        <Field label="Confirm password" htmlFor="pw2" error={errors.confirm?.message}><input id="pw2" type="password" autoComplete="new-password" className="input" {...register('confirm')} /></Field>
        {error && <p className="field-error" role="alert">{error}</p>}
        <button className="btn-primary w-full" disabled={isSubmitting}>Save new password</button>
      </form>
    </Shell>
  );
}
