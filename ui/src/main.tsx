import React from 'react';
import { createRoot } from 'react-dom/client';
import { MotionGlobalConfig } from 'framer-motion';
import App from './App';
import './styles.css';

// ?still=1 skips animations, for screenshots and automated checks
if (new URLSearchParams(location.search).has('still')) MotionGlobalConfig.skipAnimations = true;

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
