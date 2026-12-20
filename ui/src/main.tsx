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
