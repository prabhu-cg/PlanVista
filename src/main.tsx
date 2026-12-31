import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/instrument-sans/wght.css';
import '@/design-system/global.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
