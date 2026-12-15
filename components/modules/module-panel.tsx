'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Code2, Copy, KeyRound, Loader2, PanelRightOpen, Pencil, Play, Plus, Trash2, Workflow, X } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { useConfirmDialog } from '@/components/ui/confirm-dialog';
import { TokenModal, type TokenModalMode } from '@/components/tokens/token-modal';
import { EmbedDialog } from '@/components/tokens/embed-dialog';
import { AssistantEditor } from '@/components/modules/assistant-editor';
import { ModuleTestPane } from '@/components/modules/module-test-pane';
import { apiClient } from '@/lib/api';
import { APP_CONFIG } from '@/lib/constants';
import { openStaffWidget } from '@/lib/staff-widget';
import { cn } from '@/lib/utils';
import type { Module, ModuleAccessToken } from '@/lib/types';

export type ModulePanelTab = 'assistant' | 'access' | 'general';
export const MODULE_PANEL_TABS: ModulePanelTab[] = ['assistant', 'access', 'general'];

interface ModulePanelProps {
  moduleId: number | null;
  tab: ModulePanelTab;
  onTabChange: (tab: ModulePanelTab) => void;
  onClose: () => void;
  courseDefault: string | null;
  /** The module changed (name, instructions, keys…) or was deleted. */
  onChanged: () => void;
  canEdit: boolean;
  /** Render inline next to the outline (wide screens) instead of as a slide-over. */
  docked?: boolean;
  /** Very wide screens: a live test of the assistant sits beside the docked panel. */
  withTestPane?: boolean;
}

const TEST_PANE_KEY = 'tutoria_module_test_pane';

/** Copy of the student link: no staff token in it, safe to share. */
export const studentLink = (token: string) => `${APP_CONFIG.widgetUrl}/?module_token=${token}`;

/**
 * Everything about one module that is not its material: how its assistant behaves, how
 * students reach it, and its basic data. Opens over the course page (URL `?module=<id>`),
 * so the professor never leaves the discipline.
 */
export function ModulePanel({ moduleId, tab, onTabChange, onClose, courseDefault, onChanged, canEdit, docked = false, withTestPane = false }: ModulePanelProps) {
  const t = useTranslations('moduleWorkspace.panel');
  const tCommon = useTranslations('common');
  const [module, setModule] = useState<Module | null>(null);
  const [tokens, setTokens] = useState<ModuleAccessToken[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  // On by default; closing it is remembered on this browser.
  const [testOpen, setTestOpen] = useState(() => typeof window === 'undefined' || localStorage.getItem(TEST_PANE_KEY) !== 'closed');
  const [testReloadKey, setTestReloadKey] = useState(0);
  const changeTestOpen = (open: boolean) => {
    setTestOpen(open);
    try { localStorage.setItem(TEST_PANE_KEY, open ? 'open' : 'closed'); } catch { /* private mode */ }
  };

  const load = useCallback(async () => {
    if (!moduleId) return;
    setLoading(true);
    try {
      const [m, keys] = await Promise.all([
        apiClient.getModule(moduleId),
        apiClient.getModuleTokens({ moduleId, page: 1, size: 100 } as Parameters<typeof apiClient.getModuleTokens>[0]).catch(() => ({ items: [] as ModuleAccessToken[] })),
      ]);
      setModule(m);
      setTokens(keys.items || []);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [moduleId]);

  useEffect(() => {
    setModule(null);
    void load();
  }, [load]);

  const activeToken = tokens.find((k) => k.isActive);
  const testAsStudent = activeToken ? () => openStaffWidget({ moduleToken: activeToken.token, mode: 'test' }) : null;

  const heading = (
    <>
      {module && (
        <p className="text-sm text-muted-foreground">
          {[module.code, t('keysCount', { count: tokens.filter((k) => k.isActive).length })].filter(Boolean).join(' · ')}
        </p>
      )}
      <nav aria-label={t('tabsLabel')} className="-mb-px flex gap-1 overflow-x-auto pt-2">
        {MODULE_PANEL_TABS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => onTabChange(key)}
            aria-current={tab === key ? 'page' : undefined}
            className={cn(
              'shrink-0 border-b-2 px-3 py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
              tab === key ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t(`tabs.${key}`)}
          </button>
        ))}
      </nav>
    </>
  );

  const content = (
    <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {loading && !module ? (
            <div className="flex justify-center py-16"><LoadingSpinner size="lg" className="text-primary" /></div>
          ) : failed || !module ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t('loadError')}</p>
          ) : tab === 'assistant' ? (
            <AssistantEditor
              module={module}
              courseDefault={courseDefault}
              onTest={testAsStudent}
              onSaved={(patch) => { setModule((m) => (m ? { ...m, ...patch } : m)); setTestReloadKey((n) => n + 1); onChanged(); }}
            />
          ) : tab === 'access' ? (
            <AccessSection module={module} tokens={tokens} canEdit={canEdit} onChanged={() => { void load(); setTestReloadKey((n) => n + 1); onChanged(); }} />
          ) : (
            <GeneralSection
              module={module}
              canEdit={canEdit}
              onSaved={(patch) => { setModule((m) => (m ? { ...m, ...patch } : m)); onChanged(); }}
              onDeleted={() => { onChanged(); onClose(); }}
            />
          )}
        </div>
  );

  // Wide screens: the panel sits next to the outline (list + detail), nothing is covered.
  if (docked) {
    if (moduleId === null) return null;
    const showTest = withTestPane && testOpen && !!module;
    const panel = (
      <aside
        aria-label={module?.name ?? t('loadingTitle')}
        className={cn(
          'flex max-h-[calc(100vh-5rem)] min-w-0 flex-col overflow-hidden rounded-lg border bg-card',
          withTestPane ? 'w-[38rem] shrink-0' : 'sticky top-16',
        )}
      >
        <div className={cn('relative border-b px-4 pb-0 pt-3 sm:px-5', withTestPane && !testOpen ? 'pr-20' : 'pr-12')}>
          <h2 className="truncate text-base font-semibold">{module?.name ?? t('loadingTitle')}</h2>
          {heading}
          {withTestPane && !testOpen && (
            <button
              type="button"
              onClick={() => changeTestOpen(true)}
              title={t('showTest')}
              className="absolute right-11 top-3 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <PanelRightOpen aria-hidden="true" className="h-4 w-4" />
              <span className="sr-only">{t('showTest')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X aria-hidden="true" className="h-4 w-4" />
            <span className="sr-only">{tCommon('buttons.close')}</span>
          </button>
        </div>
        {content}
      </aside>
    );
    if (!withTestPane) return panel;
    return (
      <div className="sticky top-16 flex items-start gap-4">
        {panel}
        {showTest && (
          <ModuleTestPane
            moduleName={module.name}
            token={activeToken?.token ?? null}
            reloadKey={testReloadKey}
            onClose={() => changeTestOpen(false)}
            onCreateKey={canEdit ? () => onTabChange('access') : null}
          />
        )}
      </div>
    );
  }

  return (
    <Sheet open={moduleId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        closeLabel={tCommon('buttons.close')}
        aria-describedby={undefined}
        tabIndex={-1}
        // Focus the panel itself, not its first tab, so the open tab isn't shown as focused.
        onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus?.(); }}
      >
        <SheetHeader className="pb-0">
          <SheetTitle>{module?.name ?? t('loadingTitle')}</SheetTitle>
          {heading}
        </SheetHeader>
        {content}
      </SheetContent>
    </Sheet>
  );
}

function AccessSection({ module, tokens, canEdit, onChanged }: { module: Module; tokens: ModuleAccessToken[]; canEdit: boolean; onChanged: () => void }) {
  const t = useTranslations('moduleWorkspace.access');
  const [modal, setModal] = useState<{ mode: TokenModalMode; token?: ModuleAccessToken } | null>(null);
  const [embedToken, setEmbedToken] = useState<string | null>(null);

  const copy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(studentLink(token));
      toast.success(t('linkCopied'));
    } catch {
      toast.error(t('copyError'));
    }
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t('intro')}</p>

      {canEdit && (
        <Button onClick={() => setModal({ mode: 'create' })}>
          <Plus className="mr-2 h-4 w-4" />
          {t('createKey')}
        </Button>
      )}

      {tokens.length === 0 ? (
        <div className="rounded-lg border border-dashed p-6 text-center">
          <KeyRound className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-2 text-sm font-medium">{t('emptyTitle')}</p>
          <p className="text-sm text-muted-foreground">{t('emptyHelp')}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {tokens.map((key) => (
            <li key={key.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{key.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {[key.allowChat ? t('chatOn') : t('chatOff'), key.allowFileAccess ? t('filesOn') : t('filesOff')].join(' · ')}
                  </p>
                </div>
                <Badge variant={key.isActive ? 'default' : 'secondary'}>{key.isActive ? t('active') : t('inactive')}</Badge>
              </div>
              {key.isActive && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => copy(key.token)}>
                    <Copy className="mr-1.5 h-4 w-4" />
                    {t('copyLink')}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEmbedToken(key.token)}>
                    <Code2 className="mr-1.5 h-4 w-4" />
                    {t('embed')}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openStaffWidget({ moduleToken: key.token, mode: 'test' })}>
                    <Play className="mr-1.5 h-4 w-4" />
                    {t('testAsStudent')}
                  </Button>
                  {canEdit && (
                    <Button size="sm" variant="ghost" onClick={() => setModal({ mode: 'edit', token: key })}>
                      <Pencil className="mr-1.5 h-4 w-4" />
                      {t('edit')}
                    </Button>
                  )}
                </div>
              )}
              {!key.isActive && canEdit && (
                <div className="mt-3">
                  <Button size="sm" variant="ghost" onClick={() => setModal({ mode: 'edit', token: key })}>
                    <Pencil className="mr-1.5 h-4 w-4" />
                    {t('edit')}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <dl className="space-y-2 rounded-lg bg-muted/40 p-4 text-sm">
        <div><dt className="inline font-medium">{t('copyLink')}: </dt><dd className="inline text-muted-foreground">{t('copyLinkHelp')}</dd></div>
        <div><dt className="inline font-medium">{t('embed')}: </dt><dd className="inline text-muted-foreground">{t('embedHelp')}</dd></div>
        <div><dt className="inline font-medium">{t('testAsStudent')}: </dt><dd className="inline text-muted-foreground">{t('testHelp')}</dd></div>
      </dl>

      <Link href="/integrations?section=lti" className="flex items-center gap-2 text-sm text-primary hover:underline">
        <Workflow className="h-4 w-4" />
        {t('ltiLink')}
      </Link>

      <TokenModal
        mode={modal?.mode ?? 'create'}
        open={!!modal}
        onClose={() => setModal(null)}
        onSuccess={() => { const created = modal?.mode === 'create'; setModal(null); onChanged(); if (created) toast.success(t('created')); }}
        token={modal?.token}
        preselectedModuleId={module.id}
      />
      <EmbedDialog
        token={embedToken}
        onClose={() => setEmbedToken(null)}
        previewAuthToken={typeof window !== 'undefined' ? localStorage.getItem('tutoria_token') : null}
      />
    </div>
  );
}

function GeneralSection({
  module,
  canEdit,
  onSaved,
  onDeleted,
}: {
  module: Module;
  canEdit: boolean;
  onSaved: (patch: Partial<Module>) => void;
  onDeleted: () => void;
}) {
  const t = useTranslations('moduleWorkspace.general');
  const tCommon = useTranslations('common');
  const { confirm, dialog } = useConfirmDialog();
  const [name, setName] = useState(module.name);
  const [code, setCode] = useState(module.code ?? '');
  const [description, setDescription] = useState(module.description ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(module.name);
    setCode(module.code ?? '');
    setDescription(module.description ?? '');
  }, [module.id, module.name, module.code, module.description]);

  const dirty = name.trim() !== module.name || code.trim() !== (module.code ?? '') || description.trim() !== (module.description ?? '');

  const save = async () => {
    if (!name.trim() || !code.trim()) { toast.error(t('required')); return; }
    setSaving(true);
    try {
      const patch = { name: name.trim(), code: code.trim(), description: description.trim() };
      await apiClient.updateModule(module.id, patch);
      onSaved(patch);
      toast.success(t('saved'));
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : t('saveError'));
    } finally {
      setSaving(false);
    }
  };

  const remove = () =>
    confirm({
      title: t('deleteTitle', { name: module.name }),
      description: t('deleteDescription'),
      variant: 'destructive',
      confirmText: tCommon('buttons.delete'),
      cancelText: tCommon('buttons.cancel'),
      onConfirm: async () => {
        try {
          await apiClient.deleteModule(module.id);
          toast.success(t('deleted'));
          onDeleted();
        } catch {
          toast.error(t('deleteError'));
        }
      },
    });

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="module-name">{t('name')}</Label>
        <Input id="module-name" value={name} onChange={(e) => setName(e.target.value)} disabled={!canEdit} maxLength={255} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="module-code">{t('code')}</Label>
        <Input id="module-code" value={code} onChange={(e) => setCode(e.target.value)} disabled={!canEdit} maxLength={50} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="module-description">{t('description')}</Label>
        <Textarea id="module-description" value={description} onChange={(e) => setDescription(e.target.value)} disabled={!canEdit} rows={4} maxLength={500} />
      </div>
      {canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <Button onClick={save} disabled={saving || !dirty}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('save')}
          </Button>
          <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={remove}>
            <Trash2 className="mr-2 h-4 w-4" />
            {t('delete')}
          </Button>
        </div>
      )}
      {dialog}
    </div>
  );
}
