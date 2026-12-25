type HostTheme = { themeMode?: string; resolvedTheme?: string; themeAccent?: string; type?: string };
const ACCENTS: Record<string, [string, string]> = { classic: ['#2370c6','#6ea8ef'], violet: ['#8b5cf6','#b49af4'], emerald: ['#16875e','#55c79d'], amber: ['#ad7419','#e6bb6f'], pink: ['#cb4781','#ed87b2'] };
let override: 'light' | 'dark' | null = null;
let host: HostTheme | undefined;
const system = matchMedia('(prefers-color-scheme: dark)');
function cached(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
export function applyTheme() {
  const injected = (window as unknown as { __OTOOLS_THEME__?: HostTheme }).__OTOOLS_THEME__;
  const detail = host ?? injected;
  const mode = override ?? (detail?.resolvedTheme || detail?.themeMode || cached('otools:theme-mode') || 'system');
  const dark = mode === 'dark' || (mode === 'system' && system.matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.classList.toggle('light', !dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  const accent = detail?.themeAccent ?? cached('otools:theme-accent') ?? '';
  document.documentElement.style.setProperty('--accent', ACCENTS[accent]?.[dark ? 1 : 0] ?? (dark ? '#bbcea0' : '#596e40'));
}
export function toggleTheme() { override = document.documentElement.classList.contains('dark') ? 'light' : 'dark'; applyTheme(); }
export function installTheme() {
  applyTheme(); system.addEventListener('change', applyTheme);
  window.addEventListener('otools-theme-changed', event => {
    host = (event as CustomEvent<HostTheme>).detail; override = null; applyTheme();
  });
  window.addEventListener('message', event => {
    if (event.source !== window.parent || !event.data || event.data.type !== 'otools:theme-sync') return;
    host = event.data as HostTheme; override = null; applyTheme();
  });
}
