// Apply the saved theme before first paint so dark mode does not flash white.
// Kept as a file rather than inline so the Content Security Policy can block all inline scripts.
try {
  var t = localStorage.getItem('gg-theme') || 'system';
  var dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  if (dark) document.documentElement.classList.add('dark');
} catch (e) {}
