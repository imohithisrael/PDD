import { Link } from 'react-router-dom';
import { usePageTitle } from '../../components/common/PageHeader';

export default function NotFound({ inApp = false }: { inApp?: boolean }) {
  usePageTitle('Page not found');
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <p className="num text-sm text-muted">404</p>
      <h1 className="mt-2 font-brand text-2xl font-semibold">This page does not exist</h1>
      <p className="mt-2 text-sm text-muted">The link may be old, or the address may have a typo.</p>
      <Link to={inApp ? '/app' : '/'} className="btn-primary mt-6">{inApp ? 'Back to overview' : 'Back to home'}</Link>
    </div>
  );
}
