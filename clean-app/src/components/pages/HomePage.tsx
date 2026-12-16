import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { useT } from '../../i18n';
import {
  CATEGORY_METAS,
  getAllTools,
  getCategoryMeta,
  getHomeTools,
  getToolsByCategory
} from '../../tools/registry';
import { CategoryIcon } from '../layout/Icons';

export interface HomePageProps {
  onNavigate: (canonicalPath: string) => void;
  onFilePicked: (file: File, source: 'drop' | 'pick' | 'paste') => void;
  onTriggerPaste: () => void;
}

export function HomePage({
  onNavigate,
  onFilePicked,
  onTriggerPaste
}: HomePageProps) {
  const { t, toolMeta } = useT();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  return (
    <div className="px-4 sm:px-8 py-8 sm:py-10 max-w-6xl mx-auto space-y-12">
      <section className="grid lg:grid-cols-[1.15fr_1fr] gap-8 items-center">
        <div className="space-y-4">
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight leading-tight">
            {t('home.headline')}
          </h1>
          <p className="text-base leading-relaxed max-w-md text-[var(--ink-muted)]">
            {t('home.subcopy', { count: getAllTools().length })}
          </p>
        </div>

        <div
          data-drag-over={dragOver ? 'true' : 'false'}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) onFilePicked(dropped, 'drop');
          }}
          className="jk-dropzone px-6 py-9 flex flex-col items-center text-center gap-4"
        >
          <input
            ref={fileInputRef}
            type="file"
            aria-label={t('home.chooseFile')}
            className="sr-only"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (picked) onFilePicked(picked, 'pick');
              e.target.value = '';
            }}
          />
          <Upload className="w-6 h-6 text-[var(--ink-muted)]" aria-hidden="true" />
          <div>
            <h2 className="text-lg font-bold">{t('home.dropTitle')}</h2>
            <p className="text-sm text-[var(--ink-muted)] mt-0.5">{t('home.dropSubtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 text-sm font-semibold bg-[var(--ink)] text-[var(--bg)] cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {t('home.chooseFile')}
            </button>
            <button
              type="button"
              onClick={onTriggerPaste}
              className="px-4 py-2 text-sm font-semibold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {t('home.pasteBtn')}
            </button>
          </div>
        </div>
      </section>

      <section aria-labelledby="featured-tools-heading" className="space-y-4">
        <h2 id="featured-tools-heading" className="text-lg font-bold tracking-tight">
          {t('home.popularHeading')}
        </h2>
        <div className="flex flex-wrap gap-2">
          {getHomeTools().map((tool) => (
            <button
              key={tool.slug}
              type="button"
              onClick={() => onNavigate(`/tools/${tool.slug}/`)}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-sm font-medium bg-[var(--surface)] jk-tactile-sm cursor-pointer"
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: getCategoryMeta(tool.category).accentVar }}
                aria-hidden="true"
              />
              {toolMeta(tool.slug).name}
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="categories-overview-heading" className="space-y-4">
        <h2 id="categories-overview-heading" className="text-lg font-bold tracking-tight">
          {t('home.categoriesHeading')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {CATEGORY_METAS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate(`/${cat.id}/`)}
              className="p-4 text-start bg-[var(--surface)] jk-tactile cursor-pointer flex flex-col justify-start items-stretch gap-3"
              style={{ borderRadius: 'var(--radius-md)' }}
            >
              <div className="flex items-center justify-between gap-3">
                <span
                  className="w-8 h-8 inline-flex items-center justify-center"
                  style={{
                    backgroundColor: cat.accentVar,
                    color: 'var(--ink-on-accent)',
                    borderRadius: 'var(--radius-sm)'
                  }}
                >
                  <CategoryIcon category={cat.id} className="w-4 h-4" />
                </span>
                <span className="text-xs text-[var(--ink-muted)]">
                  {t('pages.category.toolsCount', { count: getToolsByCategory(cat.id).length })}
                </span>
              </div>
              <div>
                <h3 className="text-base font-bold">{t(`categories.${cat.id}.name`)}</h3>
                <p className="text-xs text-[var(--ink-muted)] leading-relaxed mt-1">
                  {t(`categories.${cat.id}.description`)}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
