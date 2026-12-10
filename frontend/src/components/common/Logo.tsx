import { Link } from 'react-router-dom';

// Two looping strokes: a coil for the gut and a curl for growth. Drawn in code so it scales cleanly.
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" className="fill-primary dark:fill-[rgb(20,83,45)]" />
      <path d="M9 15c0-5 7-6.5 9-2.5s-2.5 7-5.5 5-1-5.5 3-5.5" fill="none" stroke="#DCFCE7" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M17 22c5 0 7.5-4 6-8" fill="none" stroke="#5EEAD4" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ to = '/', compact = false }: { to?: string; compact?: boolean }) {
  return (
    <Link to={to} className="flex items-center gap-2" aria-label="GutGenome home">
      <LogoMark />
      {!compact && <span className="font-brand text-[1.15rem] font-semibold tracking-tight text-ink">GutGenome</span>}
    </Link>
  );
}
