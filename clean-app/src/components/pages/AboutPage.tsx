import { useT } from '../../i18n';

const SOURCE_URL = 'https://github.com/jellykitsite/jellykitsite.github.io';

export function AboutPage() {
  const { t } = useT();

  return (
    <div className="px-4 sm:px-8 py-6 sm:py-8 max-w-4xl mx-auto space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight">
          {t('pages.about.title')}
        </h1>
        <p className="text-sm sm:text-base text-[var(--ink-muted)]">{t('pages.about.body')}</p>
      </header>

      <section className="p-6 bg-[var(--surface)] jk-surface space-y-3">
        <h2 className="text-lg font-extrabold">{t('pages.about.licenseTitle')}</h2>
        <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
          {t('pages.about.licenseBody')}
        </p>
        <a
          href={SOURCE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono-jk text-xs font-bold underline break-all"
        >
          {SOURCE_URL}
        </a>
      </section>
    </div>
  );
}
