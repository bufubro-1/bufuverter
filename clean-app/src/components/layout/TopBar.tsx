import type { ReactNode } from 'react';
import { Globe, Menu, Moon, Sun } from 'lucide-react';
import type { LocaleCode, ParsedRoute } from '../../types/tool';
import { SUPPORTED_LOCALES, useT } from '../../i18n';
import { toggleLightDarkTheme, usePreferences } from '../../state/preferences';

export interface TopBarProps {
  route: ParsedRoute;
  viewLabel: string;
  toolHeaderSlot?: ReactNode;
  toolActionsSlot?: ReactNode;
  onChangeLocale: (locale: LocaleCode) => void;
  onOpenMobileMenu: () => void;
}

export function TopBar({
  route,
  viewLabel,
  toolHeaderSlot,
  toolActionsSlot,
  onChangeLocale,
  onOpenMobileMenu
}: TopBarProps) {
  const { t, locale } = useT();
  const { resolvedTheme } = usePreferences();
  const isToolRoute = route.kind === 'tool' && Boolean(toolHeaderSlot);

  return (
    <header className="jk-topbar">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={t('topBar.openMenu')}
          className="lg:hidden p-1.5 jk-tactile-sm bg-[var(--surface)] cursor-pointer shrink-0"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Menu className="w-4 h-4" aria-hidden="true" />
        </button>

        {isToolRoute ? (
          <div className="min-w-0 flex-1">{toolHeaderSlot}</div>
        ) : (
          <span className="text-sm text-[var(--ink-muted)] truncate">{viewLabel}</span>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {toolActionsSlot}

        <label className="hidden sm:inline-flex items-center gap-1.5 bg-[var(--surface)] px-2 py-1 jk-tactile-sm cursor-pointer" style={{ borderRadius: 'var(--radius-sm)' }}>
          <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="sr-only">{t('topBar.languageLabel')}</span>
          <select
            aria-label={t('topBar.languageLabel')}
            value={locale}
            onChange={(e) => onChangeLocale(e.target.value as LocaleCode)}
            className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer"
          >
            {SUPPORTED_LOCALES.map((loc) => (
              <option key={loc.code} value={loc.code}>
                {loc.nativeName}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => toggleLightDarkTheme()}
          aria-label={t('topBar.toggleTheme')}
          title={t('topBar.toggleTheme')}
          data-testid="theme-toggle"
          className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Moon className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
}
