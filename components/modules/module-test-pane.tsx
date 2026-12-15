'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { ExternalLink, KeyRound, RotateCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { openStaffWidget, staffWidgetUrl } from '@/lib/staff-widget';

interface ModuleTestPaneProps {
  moduleName: string;
  /** The module's active access key; null when it has none yet. */
  token: string | null;
  /** Changes whenever the assistant is saved, so the test restarts with the new instructions. */
  reloadKey: number;
  onClose: () => void;
  /** Opens the access section to create a key; null when the user can't. */
  onCreateKey: (() => void) | null;
}

/**
 * The module's assistant, live, as a student sees it (test mode, signed in as the staff member).
 * Shown beside the module editor on very wide screens so a change can be tried right away.
 */
export function ModuleTestPane({ moduleName, token, reloadKey, onClose, onCreateKey }: ModuleTestPaneProps) {
  const t = useTranslations('moduleWorkspace.testPane');
  const { resolvedTheme } = useTheme();
  const [src, setSrc] = useState('');
  // Remounting the iframe starts a fresh conversation.
  const [restarts, setRestarts] = useState(0);

  useEffect(() => {
    if (!token || !resolvedTheme) {
      setSrc('');
      return;
    }
    setSrc(staffWidgetUrl({ moduleToken: token, mode: 'test', dark: resolvedTheme === 'dark' }));
  }, [token, resolvedTheme]);

  const iconButton =
    'rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50';

  return (
    <aside
      aria-label={t('title')}
      className="flex h-[calc(100vh-15.5rem)] min-h-[32rem] w-[clamp(24rem,24vw,40rem)] shrink-0 flex-col overflow-hidden rounded-lg border bg-card"
    >
      <div className="flex items-start gap-2 border-b px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold">{t('title')}</h2>
          <p className="text-xs text-muted-foreground">{t('hint')}</p>
        </div>
        <button
          type="button"
          className={iconButton}
          disabled={!token}
          title={t('restart')}
          onClick={() => setRestarts((n) => n + 1)}
        >
          <RotateCw aria-hidden="true" className="h-4 w-4" />
          <span className="sr-only">{t('restart')}</span>
        </button>
        <button
          type="button"
          className={iconButton}
          disabled={!token}
          title={t('openInTab')}
          onClick={() => token && openStaffWidget({ moduleToken: token, mode: 'test' })}
        >
          <ExternalLink aria-hidden="true" className="h-4 w-4" />
          <span className="sr-only">{t('openInTab')}</span>
        </button>
        <button type="button" className={iconButton} title={t('close')} onClick={onClose}>
          <X aria-hidden="true" className="h-4 w-4" />
          <span className="sr-only">{t('close')}</span>
        </button>
      </div>
      <div className="relative flex-1">
        {!token ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <KeyRound aria-hidden="true" className="h-6 w-6 text-amber-600 dark:text-amber-400" />
            <p className="text-sm text-muted-foreground">{t('needsKey')}</p>
            {onCreateKey && (
              <Button size="sm" variant="outline" onClick={onCreateKey}>
                {t('createKey')}
              </Button>
            )}
          </div>
        ) : src ? (
          <iframe
            key={`${reloadKey}-${restarts}`}
            src={src}
            title={t('frameTitle', { name: moduleName })}
            className="absolute inset-0 h-full w-full border-0"
            allow="microphone; clipboard-write; clipboard-read; autoplay"
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <LoadingSpinner size="lg" className="text-primary" />
          </div>
        )}
      </div>
    </aside>
  );
}
