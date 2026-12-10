import { Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { InstallAppButton } from '../common/InstallAppButton';
import { Logo } from '../common/Logo';

const LINKS = [
  { to: '/features', label: 'Features' },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/about', label: 'About' },
  { to: '/blog', label: 'Blog' },
  { to: '/pricing', label: 'Pricing' },
];

export function PublicLayout() {
  const { status } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Logo />
          <nav aria-label="Site" className="hidden gap-5 text-sm md:flex">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => (isActive ? 'font-medium text-ink' : 'text-muted hover:text-ink')}>{l.label}</NavLink>
            ))}
          </nav>
          <div className="ml-auto hidden items-center gap-2 md:flex">
            <InstallAppButton />
            {status === 'signed-in' ? (
              <Link to="/app" className="btn-primary">Open dashboard</Link>
            ) : (
              <>
                <Link to="/login" className="btn-ghost">Sign in</Link>
                <Link to="/register" className="btn-primary">Create account</Link>
              </>
            )}
          </div>
          <button className="btn-ghost ml-auto p-2 md:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {open && (
          <nav aria-label="Site menu" className="border-t border-line px-4 py-3 md:hidden">
            {LINKS.map((l) => <Link key={l.to} to={l.to} className="block py-2 text-sm">{l.label}</Link>)}
            <InstallAppButton className="btn-quiet mt-2 w-full" />
            <div className="mt-2 flex gap-2">
              <Link to="/login" className="btn-quiet flex-1">Sign in</Link>
              <Link to="/register" className="btn-primary flex-1">Create account</Link>
            </div>
          </nav>
        )}
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:px-6 md:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-3 max-w-sm text-muted">A digestive wellness tracker built around Indian food, made as an undergraduate bioinformatics project at SIMATS Engineering.</p>
          </div>
          <div className="space-y-2">
            <p className="font-medium">Product</p>
            {LINKS.map((l) => <Link key={l.to} to={l.to} className="block text-muted hover:text-ink">{l.label}</Link>)}
          </div>
          <div className="space-y-2">
            <p className="font-medium">Information</p>
            <Link to="/contact" className="block text-muted hover:text-ink">Contact</Link>
            <Link to="/privacy" className="block text-muted hover:text-ink">Privacy policy</Link>
            <Link to="/terms" className="block text-muted hover:text-ink">Terms and conditions</Link>
          </div>
        </div>
        <p className="mx-auto max-w-6xl px-4 pb-8 text-xs text-muted sm:px-6">GutGenome is an educational project. It does not diagnose, treat or prevent any medical condition.</p>
      </footer>
    </div>
  );
}
