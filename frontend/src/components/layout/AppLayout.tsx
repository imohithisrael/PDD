import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, LogOut, Menu, Monitor, Moon, Sun, User as UserIcon, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme, type ThemeChoice } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { get, put } from '../../services/api';
import { Logo } from '../common/Logo';
import { DemoBanner } from '../common/DemoBanner';
import { OfflineBanner } from '../common/OfflineBanner';
import { NAV } from './nav';

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="space-y-5 px-3 py-4">
      {NAV.map((g) => (
        <div key={g.group}>
          <p className="px-2 pb-1.5 text-xs text-muted">{g.group}</p>
          <ul className="space-y-0.5">
            {g.items.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === '/app'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded px-2 py-1.5 text-sm transition-colors ${isActive ? 'bg-accent font-medium text-primary dark:text-primary' : 'text-ink/80 hover:bg-sunken hover:text-ink'}`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return { open, setOpen, ref };
}

// Notifications are worked out from the user's own data: nothing is sent from outside.
function Notifications() {
  const { open, setOpen, ref } = usePopover();
  const water = useQuery({ queryKey: ['water-schedule'], queryFn: () => get('/water-schedule') });
  const challenges = useQuery({ queryKey: ['challenges'], queryFn: () => get<any[]>('/challenges') });
  const { user } = useAuth();
  const items: { text: string; to: string }[] = [];
  if (user && !user.settings?.onboardingComplete) items.push({ text: 'Finish setting up your profile so suggestions fit your diet.', to: '/onboarding' });
  const due = water.data?.schedule?.filter((s: any) => s.due).length ?? 0;
  if (due) items.push({ text: `You are ${due} glass${due > 1 ? 'es' : ''} behind your water schedule today.`, to: '/app/water' });
  const active = challenges.data?.find((c) => c.status === 'active');
  if (active) {
    const next = active.days.find((d: any) => d.symptomScore == null);
    if (next) items.push({ text: `Reintroduction: log day ${next.day} for ${active.foodName}.`, to: '/app/reintroduction' });
  }
  return (
    <div className="relative" ref={ref}>
      <button className="btn-ghost relative p-2" aria-label={`Notifications (${items.length})`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Bell className="h-4 w-4" />
        {items.length > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-warn" />}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 rounded-md border border-line bg-surface p-2 shadow-lg">
          <p className="px-2 py-1.5 text-xs text-muted">Notifications</p>
          {items.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted">Nothing needs your attention.</p>
          ) : (
            items.map((n, i) => (
              <Link key={i} to={n.to} onClick={() => setOpen(false)} className="block rounded px-2 py-2 text-sm text-ink hover:bg-sunken">
                {n.text}
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const opts: { v: ThemeChoice; icon: typeof Sun; label: string }[] = [
    { v: 'light', icon: Sun, label: 'Light theme' },
    { v: 'dark', icon: Moon, label: 'Dark theme' },
    { v: 'system', icon: Monitor, label: 'Match system theme' },
  ];
  return (
    <div role="radiogroup" aria-label="Theme" className="hidden items-center rounded border border-line p-0.5 sm:flex">
      {opts.map(({ v, icon: I, label }) => (
        <button key={v} role="radio" aria-checked={theme === v} aria-label={label} title={label} onClick={() => {
          setTheme(v);
          put('/users/preferences', { theme: v }).catch(() => {}); // saved to the profile too, best effort
        }} className={`rounded p-1.5 ${theme === v ? 'bg-sunken text-ink' : 'text-muted hover:text-ink'}`}>
          <I className="h-3.5 w-3.5" />
        </button>
      ))}
    </div>
  );
}

function ProfileMenu() {
  const { user, logout } = useAuth();
  const { open, setOpen, ref } = usePopover();
  const navigate = useNavigate();
  const { notify } = useToast();
  const initials = (user?.name ?? '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Account menu" className="grid h-8 w-8 place-items-center rounded-full bg-secondary text-xs font-semibold text-white dark:text-[#04201c]">
        {initials}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-60 rounded-md border border-line bg-surface p-1.5 shadow-lg">
          <div className="border-b border-line px-2.5 py-2">
            <p className="truncate text-sm font-medium">{user?.name}</p>
            <p className="truncate text-xs text-muted">{user?.email}</p>
          </div>
          <Link to="/app/settings" onClick={() => setOpen(false)} className="mt-1 flex items-center gap-2 rounded px-2.5 py-2 text-sm hover:bg-sunken">
            <UserIcon className="h-4 w-4" /> Profile and settings
          </Link>
          <button
            onClick={async () => {
              await logout();
              notify('Signed out');
              navigate('/login');
            }}
            className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-sm hover:bg-sunken"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();
  const location = useLocation();
  useEffect(() => setMobileOpen(false), [location.pathname]);
  // The phone menu closes with Escape, like other dialogs.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  useEffect(() => {
    document.querySelector('main')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>
      <aside className="sticky top-0 hidden h-screen overflow-y-auto border-r border-line bg-surface lg:block">
        <div className="border-b border-line px-5 py-4"><Logo to="/app" /></div>
        <SideNav />
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div className="absolute inset-0 bg-black/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
            <motion.aside role="dialog" aria-modal="true" aria-label="Menu" initial={{ x: -24, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -24, opacity: 0 }} className="absolute left-0 top-0 h-full w-72 overflow-y-auto border-r border-line bg-surface">
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <Logo to="/app" />
                <button className="btn-ghost p-1.5" aria-label="Close menu" onClick={() => setMobileOpen(false)}><X className="h-4 w-4" /></button>
              </div>
              <SideNav onNavigate={() => setMobileOpen(false)} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-bg/90 px-4 backdrop-blur sm:px-6">
          <button className="btn-ghost p-2 lg:hidden" aria-label="Open menu" onClick={() => setMobileOpen(true)}><Menu className="h-5 w-5" /></button>
          <div className="lg:hidden"><Logo to="/app" compact /></div>
          {user?.isDemo && <span className="rounded border border-warn/40 bg-warn/10 px-2 py-0.5 text-xs text-ink">Synthetic demo account</span>}
          <div className="ml-auto flex items-center gap-1.5">
            <ThemeSwitch />
            <Notifications />
            <ProfileMenu />
          </div>
        </header>
        <OfflineBanner />
        <DemoBanner />
        <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-6 outline-none sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
