import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field } from '../../components/forms/Field';
import { errorMessage, post } from '../../services/api';
import { usePageTitle } from '../../components/common/PageHeader';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(80),
  email: z.string().trim().email('Enter a valid email'),
  message: z.string().trim().min(10, 'Write at least a short sentence').max(2000),
  website: z.string().optional(), // hidden from people; only bots fill it in
});
type Form = z.infer<typeof schema>;

export default function Contact() {
  usePageTitle('Contact');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting }, reset } = useForm<Form>({ resolver: zodResolver(schema) });
  const onSubmit = async (v: Form) => {
    setError('');
    try {
      await post('/contact', v);
      setSent(true);
      reset();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <h1 className="font-brand text-3xl font-semibold">Contact</h1>
      <p className="mt-3 text-muted">Questions about the project, a bug, or feedback after a demo. Messages are saved for the project team to read.</p>
      {sent ? (
        <p role="status" className="mt-8 rounded-md border border-good/30 bg-good/10 px-4 py-3 text-sm">Message sent. Thank you.</p>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4" noValidate>
          <Field label="Name" htmlFor="c-name" error={errors.name?.message}><input id="c-name" className="input" autoComplete="name" {...register('name')} /></Field>
          <Field label="Email" htmlFor="c-email" error={errors.email?.message}><input id="c-email" type="email" className="input" autoComplete="email" {...register('email')} /></Field>
          <Field label="Message" htmlFor="c-msg" error={errors.message?.message}><textarea id="c-msg" rows={6} className="input" {...register('message')} /></Field>
          <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
            <label htmlFor="c-website">Website (leave empty)</label>
            <input id="c-website" tabIndex={-1} autoComplete="off" {...register('website')} />
          </div>
          {error && <p className="field-error" role="alert">{error}</p>}
          <button className="btn-primary" disabled={isSubmitting}>{isSubmitting ? 'Sending' : 'Send message'}</button>
        </form>
      )}
    </div>
  );
}
