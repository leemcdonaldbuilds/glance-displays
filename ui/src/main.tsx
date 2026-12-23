// Demo mode (?demo=<name> in a plain browser, for screenshots). Must stay the first import: it
// sets up a stand-in for the app before live.ts looks for the real one. Does nothing inside the app.
import './demo';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { MotionGlobalConfig } from 'framer-motion';
import App from './App';
import Popup, { Confirm, Identify } from './Popup';
import './styles.css';

// ?still=1 skips animations, for screenshots and automated checks
if (new URLSearchParams(location.search).has('still')) MotionGlobalConfig.skipAnimations = true;

const popup = new URLSearchParams(location.search).get('popup');

// Lets the styles make room for differences between systems, such as their fonts. Windows needs none.
document.documentElement.dataset.platform = /Windows/.test(navigator.userAgent) ? 'windows' : /Mac OS X|Macintosh/.test(navigator.userAgent) ? 'mac' : 'linux';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {popup === 'confirm' ? <Confirm /> : popup === 'identify' ? <Identify /> : popup === 'menu' || popup === 'pill' ? <Popup kind={popup} /> : <App />}
  </React.StrictMode>,
);

// Anything that goes wrong in the page is written to glance.log next to the settings, so a
// problem that only shows up in daily use can be read afterwards.
if ('__TAURI_INTERNALS__' in window) {
  const tell = (text: string) => { import('@tauri-apps/api/core').then(m => m.invoke('note', { text: text.slice(0, 2000) })).catch(() => {}); };
  window.addEventListener('error', e => tell(`error: ${e.message} at ${e.filename}:${e.lineno}`));
  window.addEventListener('unhandledrejection', e => tell(`rejected: ${String(e.reason)}`));
}

// The slow drifting colours redraw the window without end, so they rest while another app is in use.
const rest = () => { document.documentElement.toggleAttribute('data-resting', !document.hasFocus()); };
if (!popup) { rest(); window.addEventListener('focus', rest); window.addEventListener('blur', rest); }

// Theme: 'system' follows Windows; 'light' and 'dark' are the user's own choice from Settings.
// Every Glance window reads the same stored choice and follows changes to it.
export function applyTheme() {
  // ?theme=light in the address is for looking at a page in a browser while working on it.
  const want = new URLSearchParams(location.search).get('theme') ?? localStorage.getItem('glance-theme') ?? 'system';
  const light = want === 'light' || (want === 'system' && matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
}
applyTheme();
matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme);
window.addEventListener('storage', applyTheme);
