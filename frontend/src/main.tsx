import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ensureMapLibreWorkerConfigured } from '@/components/map/map.worker';
import '@/styles/global.css';
import App from './App';

ensureMapLibreWorkerConfigured();

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root mount element (#root) was not found in index.html.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
