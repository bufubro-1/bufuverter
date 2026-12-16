import { useEffect, useState } from 'react';
import { useT } from '../../i18n';

// This app changes pages without reloading, so the browser never looks for a new version by itself.
export function UpdateNotice() {
  const { t } = useT();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!import.meta.env.PROD || !sw) return;

    const check = () => {
      if (document.visibilityState === 'visible') {
        void sw.getRegistration().then((registration) => registration?.update()).catch(() => {}); // offline
      }
    };
    // Also fires on the first visit and after a reload, when this tab already runs the newest version.
    const onNewVersion = async () => {
      const running = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      const newest = await fetch('/').then((response) => response.text());
      if (running && !newest.includes(new URL(running.src).pathname)) setReady(true);
    };

    document.addEventListener('visibilitychange', check);
    sw.addEventListener('controllerchange', onNewVersion);
    return () => {
      document.removeEventListener('visibilitychange', check);
      sw.removeEventListener('controllerchange', onNewVersion);
    };
  }, []);

  if (!ready) return null;
  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 inset-x-0 mx-auto w-fit z-50 flex items-center gap-3 ps-4 pe-2 py-2 text-sm font-semibold bg-[var(--ink)] text-[var(--bg)] rounded-lg shadow-lg"
    >
      <span>{t('update.ready')}</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="px-3 py-1.5 rounded-md bg-[var(--bg)] text-[var(--ink)] cursor-pointer"
      >
        {t('update.reload')}
      </button>
    </div>
  );
}
