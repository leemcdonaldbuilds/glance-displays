import React from 'react';
import { createRoot } from 'react-dom/client';
import { MotionGlobalConfig } from 'framer-motion';
import App from './App';
import Popup, { Confirm, Identify } from './Popup';
import './styles.css';

// ?still=1 skips animations, for screenshots and automated checks
if (new URLSearchParams(location.search).has('still')) MotionGlobalConfig.skipAnimations = true;

const popup = new URLSearchParams(location.search).get('popup');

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
