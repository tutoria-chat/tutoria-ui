'use client';

import React, { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Bot, Key, Settings2, Building2, Plus, Edit, Trash2, FileText, Sparkles, BarChart3, CheckCircle2, XCircle, ChevronDown, MoreHorizontal, Search } from 'lucide-react';
import Image from 'next/image';

const PROVIDER_LOGOS: Record<string, { src: string; alt: string }> = {
  openai: { src: '/providers/openai.png', alt: 'OpenAI' },
  anthropic: { src: '/providers/anthropic.svg', alt: 'Anthropic' },
  bedrock: { src: '/providers/bedrock.png', alt: 'AWS Bedrock' },
  deepseek: { src: '/providers/deepseek.png', alt: 'DeepSeek' },
  gemini: { src: '/providers/gemini.png', alt: 'Google Gemini' },
  xai: { src: '/providers/xai.png', alt: 'xAI' },
};

function ProviderLogo({ provider, size = 20 }: { provider: string; size?: number }) {
  const logo = PROVIDER_LOGOS[provider?.toLowerCase()];
  if (logo) {
    return <Image src={logo.src} alt={logo.alt} width={size} height={size} className="object-contain" />;
  }
  return <Bot className="h-5 w-5 text-blue-600 dark:text-blue-400" />;
}
import { PageHeader } from '@/components/layout/page-header';
import { DataTable } from '@/components/shared/data-table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Combobox } from '@/components/ui/combobox';
import { Switch } from '@/components/ui/switch';
import { SectionNav } from '@/components/layout/section-nav';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { SuperAdminOnly } from '@/components/auth/role-guard';
import { useFetch } from '@/lib/hooks';
import { apiClient } from '@/lib/api';
import { formatDateShort } from '@/lib/utils';
import { Textarea } from '@/components/ui/textarea';
import type {
  AIModel,
  AIModelCreate,
  AIProvider,
  ProviderKey,
  ProviderKeyCreate,
  CourseTypeModel,
  CourseTypeModelCreate,
  TableColumn,
} from '@/lib/types';
import { toast } from 'sonner';
import { useConfirmDialog } from '@/components/ui/confirm-dialog';

// ==================== AI Models Tab ====================
const EMPTY_AI_MODEL: AIModelCreate = {
  modelName: '',
  displayName: '',
  provider: 'openai',
  maxTokens: 4096,
  supportsVision: false,
  supportsFunctionCalling: false,
  useForFileExtraction: false,
  useForFormatting: false,
  useForTopicClassification: false,
  inputCostPer1M: 0,
  outputCostPer1M: 0,
  requiredTier: 3,
  isActive: true,
  isDeprecated: false,
  description: '',
  recommendedFor: '',
};

type ModelStatus = 'active' | 'inactive' | 'deprecated' | 'all';
const PROVIDER_NAMES: Record<string, string> = { openai: 'OpenAI', anthropic: 'Anthropic', google: 'Google', gemini: 'Google Gemini', bedrock: 'AWS Bedrock', azure: 'Azure OpenAI', deepseek: 'DeepSeek', mistral: 'Mistral' };
const providerName = (p: string) => PROVIDER_NAMES[p.toLowerCase()] ?? p.charAt(0).toUpperCase() + p.slice(1);

function AIModelsTab() {
  const t = useTranslations('models.aiModels');
  const tCommon = useTranslations('common');
  const [searchTerm, setSearchTerm] = useState('');
  const { confirm, dialog } = useConfirmDialog();

  const [allModels, setAllModels] = useState<AIModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<AIModel | null>(null);
  const [formData, setFormData] = useState<AIModelCreate>(EMPTY_AI_MODEL);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadModels = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiClient.getAIModels({ include_deprecated: true });
      setAllModels(data);
    } catch (error) {
      console.error('Failed to load AI models:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { loadModels(); }, [loadModels]);

  const filtered = allModels.filter(m =>
    m.displayName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    m.modelName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    m.provider?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const openCreate = () => {
    setEditingModel(null);
    setFormData(EMPTY_AI_MODEL);
    setIsDialogOpen(true);
  };

  const openEdit = (model: AIModel) => {
    setEditingModel(model);
    setFormData({
      modelName: model.modelName,
      displayName: model.displayName,
      provider: model.provider,
      maxTokens: model.maxTokens,
      supportsVision: model.supportsVision,
      supportsFunctionCalling: model.supportsFunctionCalling,
      useForFileExtraction: model.useForFileExtraction,
      useForFormatting: model.useForFormatting,
      useForTopicClassification: model.useForTopicClassification,
      inputCostPer1M: model.inputCostPer1M ?? 0,
      outputCostPer1M: model.outputCostPer1M ?? 0,
      requiredTier: model.requiredTier,
      isActive: model.isActive,
      isDeprecated: model.isDeprecated,
      deprecationDate: model.deprecationDate,
      description: model.description || '',
      recommendedFor: model.recommendedFor || '',
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = async () => {
    if (!formData.modelName.trim() || !formData.displayName.trim()) {
      toast.error(t('validationError'));
      return;
    }
    setIsSubmitting(true);
    try {
      if (editingModel) {
        await apiClient.updateAIModel(editingModel.id, formData);
        toast.success(t('updateSuccess'));
      } else {
        await apiClient.createAIModel(formData);
        toast.success(t('createSuccess'));
      }
      setIsDialogOpen(false);
      loadModels();
    } catch (error) {
      console.error('Failed to save AI model:', error);
      toast.error(editingModel ? t('updateError') : t('createError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (model: AIModel) => {
    try {
      await apiClient.updateAIModel(model.id, { isActive: !model.isActive });
      toast.success(model.isActive ? t('deactivateSuccess') : t('activateSuccess'));
      loadModels();
    } catch (error) {
      console.error('Failed to toggle AI model status:', error);
      toast.error(t('updateError'));
    }
  };

  const handleDelete = (model: AIModel) => {
    confirm({
      title: t('deleteConfirm'),
      description: t('deleteConfirmDesc', { name: model.displayName }),
      variant: 'destructive',
      confirmText: tCommon('buttons.delete'),
      cancelText: tCommon('buttons.cancel'),
      onConfirm: async () => {
        try {
          await apiClient.deleteAIModel(model.id);
          toast.success(t('deleteSuccess'));
          loadModels();
        } catch (error) {
          console.error('Failed to delete AI model:', error);
          toast.error(t('deleteError'));
        }
      },
    });
  };

  const updateField = <K extends keyof AIModelCreate>(field: K, value: AIModelCreate[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const [status, setStatus] = useState<ModelStatus>('active');
  const [provider, setProvider] = useState<string>('all');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const statusOf = (m: AIModel): ModelStatus => (m.isDeprecated ? 'deprecated' : m.isActive ? 'active' : 'inactive');
  const counts = useMemo(() => {
    const c: Record<ModelStatus, number> = { active: 0, inactive: 0, deprecated: 0, all: allModels.length };
    for (const m of allModels) c[statusOf(m)] += 1;
    return c;
  }, [allModels]);
  const providers = useMemo(() => Array.from(new Set(allModels.map((m) => m.provider))).sort(), [allModels]);
  const visible = filtered.filter((m) => (status === 'all' || statusOf(m) === status) && (provider === 'all' || m.provider === provider));
  const groups = useMemo(() => {
    const byProvider = new Map<string, AIModel[]>();
    for (const m of visible) byProvider.set(m.provider, [...(byProvider.get(m.provider) ?? []), m]);
    return Array.from(byProvider.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [visible]);

  // Which active model does each background job. More than one means the API picks among them.
  const roles = [
    { key: 'fileProcessing', icon: FileText, models: allModels.filter((m) => m.isActive && m.useForFileExtraction) },
    { key: 'formatting', icon: Sparkles, models: allModels.filter((m) => m.isActive && m.useForFormatting) },
    { key: 'topicClassification', icon: BarChart3, models: allModels.filter((m) => m.isActive && m.useForTopicClassification) },
  ] as const;
  const tierLabels: Record<number, string> = { 1: 'Starter', 2: 'Professional', 3: 'Business' };
  const money = (v?: number | null) => (v != null ? `$${v.toFixed(2)}` : '—');

  return (
    <div className="space-y-4">
      {/* What runs where, at a glance */}
      <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border bg-card px-4 py-3">
          <dt className="text-xs text-muted-foreground">{t('summary.active')}</dt>
          <dd className="mt-0.5 text-lg font-semibold tabular-nums">{counts.active}<span className="text-sm font-normal text-muted-foreground"> / {counts.all}</span></dd>
        </div>
        {roles.map(({ key, icon: Icon, models }) => (
          <div key={key} className="min-w-0 rounded-lg border bg-card px-4 py-3">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><Icon aria-hidden="true" className="h-3.5 w-3.5" />{t(key)}</dt>
            <dd className={cn('mt-0.5 truncate text-sm font-medium', models.length === 0 && 'text-amber-700 dark:text-amber-400')} title={models.map((m) => m.displayName).join(', ')}>
              {models.length ? models.map((m) => m.displayName).join(', ') : t('summary.none')}
            </dd>
          </div>
        ))}
      </dl>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 basis-full sm:basis-64">
          <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder={t('searchPlaceholder')} aria-label={t('searchPlaceholder')} className="h-9 pl-8" />
        </div>
        <div role="group" aria-label={t('filters.status')} className="inline-flex rounded-lg border p-0.5">
          {(['active', 'inactive', 'deprecated', 'all'] as ModelStatus[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={status === key}
              onClick={() => setStatus(key)}
              className={cn(
                'rounded-md px-2.5 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                status === key ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t(`filters.${key}`)} <span className="tabular-nums opacity-70">{counts[key]}</span>
            </button>
          ))}
        </div>
        <Select value={provider} onValueChange={setProvider}>
          <SelectTrigger className="h-9 w-auto min-w-36" aria-label={t('filters.provider')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('filters.allProviders')}</SelectItem>
            {providers.map((p) => (
              <SelectItem key={p} value={p}>{providerName(p)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button onClick={openCreate} size="sm" className="ml-auto">
          <Plus aria-hidden="true" className="mr-2 h-4 w-4" />
          {t('addModel')}
        </Button>
      </div>

      {/* Models, grouped by provider */}
      {loading ? (
        <div className="flex justify-center py-16"><LoadingSpinner size="lg" className="text-primary" /></div>
      ) : groups.length === 0 ? (
        <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">{t('emptyMessage')}</p>
      ) : (
        <div className="space-y-3">
          {groups.map(([prov, models]) => {
            const open = openGroups[prov] ?? true;
            const activeCount = models.filter((m) => m.isActive && !m.isDeprecated).length;
            return (
              <section key={prov} className="@container overflow-hidden rounded-lg border bg-card">
                <h2>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenGroups((g) => ({ ...g, [prov]: !open }))}
                    className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <ChevronDown aria-hidden="true" className={cn('h-4 w-4 text-muted-foreground transition-transform', !open && '-rotate-90')} />
                    <ProviderLogo provider={prov} size={18} />
                    <span className="font-semibold">{providerName(prov)}</span>
                    <span className="text-sm text-muted-foreground">{t('groupSummary', { count: models.length, active: activeCount })}</span>
                  </button>
                </h2>
                {open && (
                  <ul className="divide-y border-t">
                    {models.map((model) => (
                      <li key={model.id} className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-2.5 @3xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_7rem_7rem_6.5rem_auto]', !model.isActive && 'bg-muted/20')}>
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 truncate font-medium">
                            {model.isActive
                              ? <CheckCircle2 aria-label={t('active')} className="h-4 w-4 shrink-0 text-green-600 dark:text-green-500" />
                              : <XCircle aria-label={t('inactive')} className="h-4 w-4 shrink-0 text-muted-foreground" />}
                            <span className="truncate">{model.displayName}</span>
                            {model.isDeprecated && <Badge variant="destructive" className="text-xs">{t('deprecated')}</Badge>}
                          </p>
                          <p className="truncate font-mono text-xs text-muted-foreground">{model.modelName}</p>
                        </div>
                        <div className="col-span-2 row-start-2 flex flex-wrap gap-1 @3xl:col-span-1 @3xl:row-start-auto">
                          {model.useForFileExtraction && <Badge variant="outline" className="text-xs" title={t('fileProcessingTooltip')}><FileText aria-hidden="true" className="mr-1 h-3 w-3" />{t('fileProcessing')}</Badge>}
                          {model.useForFormatting && <Badge variant="outline" className="text-xs" title={t('formattingTooltip')}><Sparkles aria-hidden="true" className="mr-1 h-3 w-3" />{t('formatting')}</Badge>}
                          {model.useForTopicClassification && <Badge variant="outline" className="text-xs" title={t('topicClassificationTooltip')}><BarChart3 aria-hidden="true" className="mr-1 h-3 w-3" />{t('topicClassification')}</Badge>}
                        </div>
                        <p className="hidden text-sm tabular-nums @3xl:block"><span className="sr-only">{t('columns.inputCost')}: </span>{money(model.inputCostPer1M)}<span className="text-xs text-muted-foreground"> {t('perMillionIn')}</span></p>
                        <p className="hidden text-sm tabular-nums @3xl:block"><span className="sr-only">{t('columns.outputCost')}: </span>{money(model.outputCostPer1M)}<span className="text-xs text-muted-foreground"> {t('perMillionOut')}</span></p>
                        <p className="hidden @3xl:block"><Badge variant="outline" className="text-xs">{tierLabels[model.requiredTier] ?? `Tier ${model.requiredTier}`}</Badge></p>
                        <div className="col-start-2 row-start-1 flex items-center gap-1 @3xl:col-start-auto @3xl:row-start-auto">
                          <Switch
                            checked={model.isActive}
                            onCheckedChange={() => handleToggleActive(model)}
                            aria-label={t(model.isActive ? 'deactivateFor' : 'activateFor', { name: model.displayName })}
                          />
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="sm" aria-label={t('actionsFor', { name: model.displayName })}>
                                <MoreHorizontal aria-hidden="true" className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => openEdit(model)}>
                                <Edit aria-hidden="true" className="mr-2 h-4 w-4" />{tCommon('buttons.edit')}
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => handleDelete(model)} className="text-destructive focus:text-destructive">
                                <Trash2 aria-hidden="true" className="mr-2 h-4 w-4" />{tCommon('buttons.delete')}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingModel ? t('editTitle') : t('createTitle')}</DialogTitle>
            <DialogDescription>{editingModel ? t('editDescription') : t('createDescription')}</DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">{t('form.modelName')}</label>
              <Input
                value={formData.modelName}
                onChange={(e) => updateField('modelName', e.target.value)}
                placeholder="gpt-4o"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('form.displayName')}</label>
              <Input
                value={formData.displayName}
                onChange={(e) => updateField('displayName', e.target.value)}
                placeholder="GPT-4o"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('form.provider')}</label>
              <Select value={formData.provider} onValueChange={(v) => updateField('provider', v as AIProvider)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="openai">OpenAI</SelectItem>
                  <SelectItem value="anthropic">Anthropic</SelectItem>
                  <SelectItem value="bedrock">AWS Bedrock</SelectItem>
                  <SelectItem value="deepseek">DeepSeek</SelectItem>
                  <SelectItem value="gemini">Google Gemini</SelectItem>
                  <SelectItem value="xai">xAI (Grok)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('form.maxTokens')}</label>
              <Input
                type="number"
                min="1"
                value={formData.maxTokens}
                onChange={(e) => updateField('maxTokens', parseInt(e.target.value) || 0)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('columns.inputCost')} ($)</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={formData.inputCostPer1M ?? 0}
                onChange={(e) => updateField('inputCostPer1M', parseFloat(e.target.value) || 0)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('columns.outputCost')} ($)</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={formData.outputCostPer1M ?? 0}
                onChange={(e) => updateField('outputCostPer1M', parseFloat(e.target.value) || 0)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('columns.tier')}</label>
              <Select value={formData.requiredTier.toString()} onValueChange={(v) => updateField('requiredTier', parseInt(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 - Starter</SelectItem>
                  <SelectItem value="2">2 - Professional</SelectItem>
                  <SelectItem value="3">3 - Business</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium mb-1">{t('form.description')}</label>
              <Textarea
                value={formData.description || ''}
                onChange={(e) => updateField('description', e.target.value)}
                rows={2}
              />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium mb-1">{t('form.recommendedFor')}</label>
              <Input
                value={formData.recommendedFor || ''}
                onChange={(e) => updateField('recommendedFor', e.target.value)}
              />
            </div>
            <div className="col-span-2 grid grid-cols-2 gap-3">
              <div className="flex items-center justify-between rounded-lg border p-3">
                <span className="text-sm font-medium">{t('form.supportsVision')}</span>
                <Switch checked={formData.supportsVision} onCheckedChange={(v) => updateField('supportsVision', v)} />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <span className="text-sm font-medium">{t('form.supportsFunctions')}</span>
                <Switch checked={formData.supportsFunctionCalling} onCheckedChange={(v) => updateField('supportsFunctionCalling', v)} />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-500" />
                  <span className="text-sm font-medium">{t('form.useForFileProcessing')}</span>
                </div>
                <Switch checked={formData.useForFileExtraction} onCheckedChange={(v) => updateField('useForFileExtraction', v)} />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-purple-500" />
                  <span className="text-sm font-medium">{t('form.useForFormatting')}</span>
                </div>
                <Switch checked={formData.useForFormatting} onCheckedChange={(v) => updateField('useForFormatting', v)} />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-amber-500" />
                  <span className="text-sm font-medium">{t('form.useForTopicClassification')}</span>
                </div>
                <Switch checked={formData.useForTopicClassification} onCheckedChange={(v) => updateField('useForTopicClassification', v)} />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <span className="text-sm font-medium">{t('active')}</span>
                <Switch checked={formData.isActive} onCheckedChange={(v) => updateField('isActive', v)} />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <span className="text-sm font-medium">{t('deprecated')}</span>
                <Switch checked={formData.isDeprecated} onCheckedChange={(v) => updateField('isDeprecated', v)} />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              {tCommon('buttons.cancel')}
            </Button>
            <Button onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? t('saving') : editingModel ? tCommon('buttons.save') : t('addModel')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {dialog}
    </div>
  );
}

// ==================== API Keys Tab ====================
function APIKeysTab() {
  const t = useTranslations('models.apiKeys');
  const tCommon = useTranslations('common');
  const [searchTerm, setSearchTerm] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newKey, setNewKey] = useState<ProviderKeyCreate>({
    provider: 'openai',
    keyName: '',
    apiKey: '',
    region: '',
    priority: 1,
    isActive: true,
  });
  const [awsAccessKeyId, setAwsAccessKeyId] = useState('');
  const [awsSecretAccessKey, setAwsSecretAccessKey] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { confirm, dialog } = useConfirmDialog();

  const { data: providerKeys, loading } = useFetch<ProviderKey[]>('/api/provider-keys/');

  const keys = providerKeys || [];
  const filtered = keys.filter(k =>
    k.keyName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    k.provider?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleCreateKey = async () => {
    const isBedrock = newKey.provider === 'bedrock';
    if (!newKey.keyName.trim()) {
      toast.error(t('validationError'));
      return;
    }
    if (isBedrock) {
      if (!awsAccessKeyId.trim() || !awsSecretAccessKey.trim()) {
        toast.error(t('awsCredsRequired'));
        return;
      }
    } else if (!newKey.apiKey.trim()) {
      toast.error(t('validationError'));
      return;
    }

    const payload = { ...newKey };
    if (isBedrock) {
      payload.apiKey = JSON.stringify({ accessKeyId: awsAccessKeyId, secretAccessKey: awsSecretAccessKey });
    }

    setIsSubmitting(true);
    try {
      await apiClient.createProviderKey(payload);
      toast.success(t('createSuccess'));
      setIsCreateOpen(false);
      setNewKey({ provider: 'openai', keyName: '', apiKey: '', region: '', priority: 1, isActive: true });
      setAwsAccessKeyId('');
      setAwsSecretAccessKey('');
      window.location.reload();
    } catch (error) {
      console.error('Failed to create provider key:', error);
      toast.error(t('createError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteKey = async (id: number) => {
    confirm({
      title: t('deleteConfirm'),
      description: t('deleteConfirmDesc'),
      variant: 'destructive',
      confirmText: tCommon('buttons.delete'),
      cancelText: tCommon('buttons.cancel'),
      onConfirm: async () => {
        try {
          await apiClient.deleteProviderKey(id);
          toast.success(t('deleteSuccess'));
          window.location.reload();
        } catch (error) {
          console.error('Failed to delete provider key:', error);
          toast.error(t('deleteError'));
        }
      }
    });
  };

  const columns: TableColumn<ProviderKey>[] = [
    {
      key: 'keyName',
      label: t('columns.name'),
      sortable: true,
      render: (_, key) => (
        <div className="flex items-center space-x-3">
          <div className="h-10 w-10 rounded-lg bg-amber-100 dark:bg-amber-950 flex items-center justify-center">
            <Key className="h-5 w-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <div className="font-medium">{key.keyName}</div>
            <div className="text-sm text-muted-foreground font-mono">
              {key.maskedKey || '***...****'}
            </div>
          </div>
        </div>
      )
    },
    {
      key: 'provider',
      label: t('columns.provider'),
      sortable: true,
      render: (_, key) => (
        <div className="flex items-center gap-2">
          <ProviderLogo provider={key.provider} size={16} />
          <Badge variant="outline" className="capitalize">{key.provider}</Badge>
        </div>
      )
    },
    {
      key: 'priority',
      label: t('columns.priority'),
      sortable: true,
      render: (value) => <span className="font-mono">{value as number}</span>
    },
    {
      key: 'isActive',
      label: t('columns.status'),
      render: (_, key) => (
        <div className="flex items-center gap-2">
          <Badge variant={key.isActive ? 'default' : 'secondary'}>
            {key.isActive ? t('active') : t('inactive')}
          </Badge>
          {key.failureCount > 0 && (
            <Badge variant="destructive">{t('failures', { count: key.failureCount })}</Badge>
          )}
        </div>
      )
    },
    {
      key: 'lastUsedAt',
      label: t('columns.lastUsed'),
      render: (value) => value ? formatDateShort(value as string) : t('never')
    },
    {
      key: 'actions',
      label: t('columns.actions'),
      width: '80px',
      render: (_, key) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => handleDeleteKey(key.id)}
          aria-label={tCommon('buttons.delete')}
        >
          <Trash2 aria-hidden="true" className="h-4 w-4 text-destructive" />
        </Button>
      )
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setIsCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          {t('addKey')}
        </Button>
      </div>

      <Card className="border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20">
        <CardContent className="pt-4 pb-4">
          <p className="text-sm text-amber-800 dark:text-amber-200">
            <Key className="inline h-4 w-4 mr-1" />
            {t('encryptionNotice')}
          </p>
        </CardContent>
      </Card>

      <DataTable
        data={filtered}
        columns={columns}
        loading={loading}
        search={{
          value: searchTerm,
          placeholder: t('searchPlaceholder'),
          onSearchChange: setSearchTerm
        }}
        emptyMessage={t('emptyMessage')}
      />

      {/* Create Key Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('createTitle')}</DialogTitle>
            <DialogDescription>{t('createDescription')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">{t('form.provider')}</label>
              <Select value={newKey.provider} onValueChange={(v) => setNewKey(prev => ({ ...prev, provider: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="openai">OpenAI</SelectItem>
                  <SelectItem value="anthropic">Anthropic</SelectItem>
                  <SelectItem value="bedrock">AWS Bedrock</SelectItem>
                  <SelectItem value="deepseek">DeepSeek</SelectItem>
                  <SelectItem value="gemini">Google Gemini</SelectItem>
                  <SelectItem value="xai">xAI (Grok)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('form.keyName')}</label>
              <Input
                value={newKey.keyName}
                onChange={(e) => setNewKey(prev => ({ ...prev, keyName: e.target.value }))}
                placeholder={t('form.keyNamePlaceholder')}
              />
            </div>
            {newKey.provider === 'bedrock' ? (
              <>
                <div>
                  <label className="block text-sm font-medium mb-1">{t('form.awsAccessKeyId')}</label>
                  <Input
                    type="password"
                    value={awsAccessKeyId}
                    onChange={(e) => setAwsAccessKeyId(e.target.value)}
                    placeholder="AKIA..."
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">{t('form.awsSecretAccessKey')}</label>
                  <Input
                    type="password"
                    value={awsSecretAccessKey}
                    onChange={(e) => setAwsSecretAccessKey(e.target.value)}
                    placeholder="wJalr..."
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">{t('form.region')}</label>
                  <Input
                    value={newKey.region || ''}
                    onChange={(e) => setNewKey(prev => ({ ...prev, region: e.target.value }))}
                    placeholder="us-east-2"
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-sm font-medium mb-1">{t('form.apiKey')}</label>
                  <Input
                    type="password"
                    value={newKey.apiKey}
                    onChange={(e) => setNewKey(prev => ({ ...prev, apiKey: e.target.value }))}
                    placeholder={t('form.apiKeyPlaceholder')}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">{t('form.region')}</label>
                  <Input
                    value={newKey.region || ''}
                    onChange={(e) => setNewKey(prev => ({ ...prev, region: e.target.value }))}
                    placeholder={t('form.regionPlaceholder')}
                  />
                </div>
              </>
            )}
            <div>
              <label className="block text-sm font-medium mb-1">{t('form.priority')}</label>
              <Input
                type="number"
                min={1}
                value={newKey.priority}
                onChange={(e) => setNewKey(prev => ({ ...prev, priority: parseInt(e.target.value) || 1 }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
              {tCommon('buttons.cancel')}
            </Button>
            <Button onClick={handleCreateKey} disabled={isSubmitting}>
              {isSubmitting ? t('creating') : t('addKey')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {dialog}
    </div>
  );
}

// ==================== Course Type Config Tab ====================
function CourseTypeConfigTab() {
  const t = useTranslations('models.courseTypeConfig');
  const tCommon = useTranslations('common');
  const tCourseTypes = useTranslations('courseTypes');
  const { confirm, dialog } = useConfirmDialog();

  const getCourseTypeLabel = (enumValue: string): string => {
    const keyMap: Record<string, string> = {
      'MathLogic': 'mathLogic',
      'Programming': 'programming',
      'TheoryText': 'theoryText',
    };
    const key = keyMap[enumValue];
    return key ? tCourseTypes(`${key}.name`) : enumValue;
  };
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedCourseType, setSelectedCourseType] = useState<string>('all');
  const [newConfig, setNewConfig] = useState<CourseTypeModelCreate>({
    courseType: 'MathLogic',
    aiModelId: 0,
    priority: 1,
    isActive: true,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: courseTypeModels, loading } = useFetch<CourseTypeModel[]>(
    `/api/course-type-models/${selectedCourseType && selectedCourseType !== 'all' ? `?courseType=${selectedCourseType}` : ''}`
  );
  const { data: aiModels } = useFetch<AIModel[]>('/api/ai-models/');

  const models = courseTypeModels || [];
  const allAIModels = aiModels || [];
  const courseTypes = ['MathLogic', 'Programming', 'TheoryText'];

  const handleCreate = async () => {
    if (!newConfig.aiModelId) {
      toast.error(t('selectModelError'));
      return;
    }
    setIsSubmitting(true);
    try {
      await apiClient.createCourseTypeModel(newConfig);
      toast.success(t('createSuccess'));
      setIsCreateOpen(false);
      window.location.reload();
    } catch (error) {
      console.error('Failed to create course type model:', error);
      toast.error(t('createError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    confirm({
      title: t('deleteConfirm'),
      description: t('deleteConfirmDesc'),
      variant: 'destructive',
      confirmText: tCommon('buttons.delete'),
      cancelText: tCommon('buttons.cancel'),
      onConfirm: async () => {
        try {
          await apiClient.deleteCourseTypeModel(id);
          toast.success(t('deleteSuccess'));
          window.location.reload();
        } catch (error) {
          toast.error(t('deleteError'));
        }
      }
    });
  };

  const columns: TableColumn<CourseTypeModel>[] = [
    {
      key: 'courseType',
      label: t('columns.courseType'),
      sortable: true,
      render: (value) => (
        <Badge variant="outline">{getCourseTypeLabel(value as string)}</Badge>
      )
    },
    {
      key: 'aiModel',
      label: t('columns.model'),
      render: (_, item) => (
        <div>
          <div className="font-medium">{item.aiModelDisplayName || item.aiModel?.displayName || `Model #${item.aiModelId}`}</div>
          <div className="text-sm text-muted-foreground font-mono">{item.aiModelName || item.aiModel?.modelName}</div>
        </div>
      )
    },
    {
      key: 'priority',
      label: t('columns.priority'),
      sortable: true,
      render: (value) => <span className="font-mono">{value as number}</span>
    },
    {
      key: 'isActive',
      label: t('columns.status'),
      render: (_, item) => (
        <Badge variant={item.isActive ? 'default' : 'secondary'}>
          {item.isActive ? t('active') : t('inactive')}
        </Badge>
      )
    },
    {
      key: 'actions',
      label: t('columns.actions'),
      width: '80px',
      render: (_, item) => (
        <Button variant="ghost" size="sm" onClick={() => handleDelete(item.id)} aria-label={tCommon('buttons.delete')}>
          <Trash2 aria-hidden="true" className="h-4 w-4 text-destructive" />
        </Button>
      )
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Select value={selectedCourseType} onValueChange={setSelectedCourseType}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder={t('filterAll')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('filterAll')}</SelectItem>
            {courseTypes.map(ct => (
              <SelectItem key={ct} value={ct}>{getCourseTypeLabel(ct)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button onClick={() => setIsCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          {t('addConfig')}
        </Button>
      </div>

      <DataTable
        data={models}
        columns={columns}
        loading={loading}
        emptyMessage={t('emptyMessage')}
      />

      {/* Create Config Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('createTitle')}</DialogTitle>
            <DialogDescription>{t('createDescription')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">{t('form.courseType')}</label>
              <Select value={newConfig.courseType} onValueChange={(v) => setNewConfig(prev => ({ ...prev, courseType: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {courseTypes.map(ct => (
                    <SelectItem key={ct} value={ct}>{getCourseTypeLabel(ct)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('form.aiModel')}</label>
              <Combobox
                options={allAIModels.filter(m => m.isActive).map(m => ({
                  value: m.id.toString(),
                  label: `${m.displayName} (${m.provider})`,
                }))}
                value={newConfig.aiModelId ? newConfig.aiModelId.toString() : ''}
                onValueChange={(v) => setNewConfig(prev => ({ ...prev, aiModelId: parseInt(v) || 0 }))}
                placeholder={t('form.selectModel')}
                searchPlaceholder={t('form.searchModel') ?? undefined}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('form.priority')}</label>
              <Input
                type="number"
                min={1}
                value={newConfig.priority}
                onChange={(e) => setNewConfig(prev => ({ ...prev, priority: parseInt(e.target.value) || 1 }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
              {tCommon('buttons.cancel')}
            </Button>
            <Button onClick={handleCreate} disabled={isSubmitting}>
              {isSubmitting ? t('creating') : t('addConfig')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {dialog}
    </div>
  );
}

// ==================== University Overrides Tab ====================
function UniversityOverridesTab() {
  const t = useTranslations('models.universityOverrides');
  const tCourseTypes = useTranslations('courseTypes');
  const [selectedUniversityId, setSelectedUniversityId] = useState<string>('');

  const getCourseTypeLabel = (enumValue: string): string => {
    const keyMap: Record<string, string> = {
      'MathLogic': 'mathLogic',
      'Programming': 'programming',
      'TheoryText': 'theoryText',
    };
    const key = keyMap[enumValue];
    return key ? tCourseTypes(`${key}.name`) : enumValue;
  };

  const { data: universities } = useFetch<{ items: { id: number; name: string }[] }>('/api/universities/?page=1&size=100');
  const { data: courseTypeModels, loading } = useFetch<CourseTypeModel[]>(
    selectedUniversityId
      ? `/api/course-type-models/university/${selectedUniversityId}`
      : null
  );

  const univList = universities?.items || [];
  const models = courseTypeModels || [];

  const columns: TableColumn<CourseTypeModel>[] = [
    {
      key: 'courseType',
      label: t('columns.courseType'),
      render: (value) => <Badge variant="outline">{getCourseTypeLabel(value as string)}</Badge>
    },
    {
      key: 'aiModel',
      label: t('columns.model'),
      render: (_, item) => (
        <div>
          <div className="font-medium">{item.aiModelDisplayName || item.aiModel?.displayName || `Model #${item.aiModelId}`}</div>
          <div className="text-sm text-muted-foreground font-mono">{item.aiModelName || item.aiModel?.modelName}</div>
        </div>
      )
    },
    {
      key: 'priority',
      label: t('columns.priority'),
      render: (value) => <span className="font-mono">{value as number}</span>
    },
    {
      key: 'isActive',
      label: t('columns.status'),
      render: (_, item) => (
        <Badge variant={item.isActive ? 'default' : 'secondary'}>
          {item.isActive ? t('active') : t('inactive')}
        </Badge>
      )
    },
  ];

  return (
    <div className="space-y-4">
      <div className="w-[300px]">
        <Combobox
          options={univList.map(u => ({
            value: u.id.toString(),
            label: u.name,
          }))}
          value={selectedUniversityId}
          onValueChange={setSelectedUniversityId}
          placeholder={t('selectUniversity')}
          searchPlaceholder={t('searchUniversity') ?? undefined}
        />
      </div>

      {selectedUniversityId ? (
        <DataTable
          data={models}
          columns={columns}
          loading={loading}
          emptyMessage={t('emptyMessage')}
        />
      ) : (
        <Card>
          <CardContent className="pt-6 text-center text-muted-foreground">
            <Building2 className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
            <p>{t('selectUniversityPrompt')}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ==================== Main Models Page ====================
const MODEL_SECTIONS = ['models', 'keys', 'course-types', 'institutions'] as const;
type ModelSection = (typeof MODEL_SECTIONS)[number];

function ModelsHub() {
  const t = useTranslations('models');
  const requested = useSearchParams().get('section');
  const section: ModelSection = (MODEL_SECTIONS as readonly string[]).includes(requested ?? '') ? (requested as ModelSection) : 'models';

  return (
    <SuperAdminOnly>
      <div className="space-y-5">
        <PageHeader title={t('title')} description={t('description')} breadcrumbs={[{ label: t('title'), isCurrentPage: true }]} />
        <SectionNav
          label={t('sectionsLabel')}
          active={section}
          items={[
            { key: 'models', label: t('tabs.aiModels'), icon: Bot },
            { key: 'keys', label: t('tabs.apiKeys'), icon: Key },
            { key: 'course-types', label: t('tabs.courseTypeConfig'), icon: Settings2 },
            { key: 'institutions', label: t('tabs.universityOverrides'), icon: Building2 },
          ]}
        />
        {section === 'models' && <AIModelsTab />}
        {section === 'keys' && <APIKeysTab />}
        {section === 'course-types' && <CourseTypeConfigTab />}
        {section === 'institutions' && <UniversityOverridesTab />}
      </div>
    </SuperAdminOnly>
  );
}

export default function ModelsPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[60vh] items-center justify-center"><LoadingSpinner size="xl" className="text-primary" /></div>}>
      <ModelsHub />
    </Suspense>
  );
}
