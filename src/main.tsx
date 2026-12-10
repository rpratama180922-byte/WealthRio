import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const isElectronDesktop =
  typeof window !== 'undefined' && Boolean((window as Window & { desktopAPI?: { isDesktop?: boolean } }).desktopAPI?.isDesktop);

if (typeof window !== 'undefined' && !isElectronDesktop && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // ignore registration failures in restricted iframe contexts
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
