import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ensureMapLibreWorkerConfigured } from '@/components/map/map.worker';
import '@/styles/global.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root mount element (#root) was not found in index.html.');
}

const root = createRoot(rootElement);

async function startApplication() {
  try {
    ensureMapLibreWorkerConfigured();
    const { default: App } = await import('./App');
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  } catch (error) {
    console.error('Unable to initialize Fleet AI:', error);
    root.render(
      <main className="flex min-h-screen items-center justify-center bg-[#f7faf9] p-6 text-slate-700">
        <section className="max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm" role="alert">
          <h1 className="text-lg font-semibold">Fleet AI could not start</h1>
          <p className="mt-2 text-sm">Check the deployment configuration, then reload the page.</p>
          <button
            type="button"
            className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white"
            onClick={() => window.location.reload()}
          >
            Reload application
          </button>
        </section>
      </main>,
    );
  }
}

void startApplication();
