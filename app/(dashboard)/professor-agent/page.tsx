'use client';

import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { PageHeader } from '@/components/layout/page-header';
import { apiClient } from '@/lib/api';
import type { ProfessorAgent, ProfessorAgentFile } from '@/lib/types';
import { openStaffWidget, staffWidgetUrl } from '@/lib/staff-widget';
import { useTheme } from 'next-themes';
import { useAuth } from '@/components/auth/auth-provider';
import { Combobox } from '@/components/ui/combobox';
import { UniversityCombobox, fetchUniversityOptions } from '@/components/universities/university-combobox';
import { ExternalLink, Bot, Upload, Trash2, FileText, FlaskConical } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';

/** The system institution and the B2C student-app tenant have no classes to look at. */
const NO_CLASSES_CODES = ['SYSTEM', 'TUTORIA-ESTUDANTES'];

export default function ProfessorAgentPage() {
  const t = useTranslations('professorAgent');
  const [loading, setLoading] = useState(true);
  const [agent, setAgent] = useState<ProfessorAgent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [agentFiles, setAgentFiles] = useState<ProfessorAgentFile[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [deletingFileId, setDeletingFileId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { user } = useAuth();
  const isSuperAdmin = user?.userType === 'super_admin';
  // Which institution the agent opens in: super admins pick any; staff linked to
  // several institutions pick one of theirs.
  const universityOptions = (user?.universities ?? []).map((u) => ({ value: String(u.id), label: u.name }));
  // Super admins: the picker searches every institution on the server, so the page only keeps the open one.
  const [adminUniversity, setAdminUniversity] = useState<{ id: string; name: string } | null>(null);
  // Remember the last institution picked.
  const [universityId, setUniversityIdState] = useState<string>(() =>
    typeof window !== 'undefined' ? localStorage.getItem('tutoria_agent_university') || '' : ''
  );
  const setUniversityId = (val: string) => {
    setUniversityIdState(val);
    if (val) localStorage.setItem('tutoria_agent_university', val);
    else localStorage.removeItem('tutoria_agent_university');
  };
  const homeId = user?.universityId ? String(user.universityId) : '';
  const pickedIsValid = !!universityId && universityOptions.some((o) => o.value === universityId);
  const effectiveUniversityId = isSuperAdmin
    ? adminUniversity?.id ?? ''
    : pickedIsValid
      ? universityId
      : homeId || universityOptions[0]?.value || '';

  // Super admins open in the institution used last, or in the first one of the list.
  useEffect(() => {
    if (!isSuperAdmin) return;
    let cancelled = false;
    const openIn = (u?: { id: number; name: string }) => {
      if (!cancelled && u) setAdminUniversity((current) => current ?? { id: String(u.id), name: u.name });
    };
    const openFirst = async () => {
      const { items } = await fetchUniversityOptions('', 1);
      openIn(items.find((o) => !NO_CLASSES_CODES.includes(o.data.code))?.data);
    };
    const saved = Number(localStorage.getItem('tutoria_agent_university'));
    (saved ? apiClient.getUniversity(saved).then(openIn, openFirst) : openFirst())
      .catch((err) => console.error('Failed to load institutions:', err));
    return () => { cancelled = true; };
  }, [isSuperAdmin]);

  // The widget is embedded here so staff never leave the dashboard. Built on the
  // client (it carries the dashboard token, which the widget strips from its URL).
  const { resolvedTheme } = useTheme();
  const [widgetSrc, setWidgetSrc] = useState('');
  useEffect(() => {
    if (!resolvedTheme || (isSuperAdmin && !effectiveUniversityId)) return;
    setWidgetSrc(staffWidgetUrl({
      universityId: effectiveUniversityId ? Number(effectiveUniversityId) : null,
      dark: resolvedTheme === 'dark',
    }));
  }, [effectiveUniversityId, resolvedTheme, isSuperAdmin]);

  useEffect(() => {
    loadAgent();
  }, []);

  async function loadAgent() {
    try {
      setLoading(true);
      const agentData = await apiClient.getMyProfessorAgent();
      setAgent(agentData);
      setError(null);
      const files = await apiClient.getProfessorAgentFiles(agentData.id);
      setAgentFiles(files);
    } catch (err) {
      if (err instanceof Error && err.message.includes('404')) {
        setAgent(null);
        setError('no_agent');
      } else {
        console.error('Error loading professor agent:', err);
        setError('error');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    if (!agent || !e.target.files?.[0]) return;
    const file = e.target.files[0];
    setUploadingFile(true);
    try {
      const formData = new FormData();
      formData.append('File', file);
      const created = await apiClient.uploadProfessorAgentFile(agent.id, formData);
      setAgentFiles(prev => [created, ...prev]);
      toast.success(t('files.uploadSuccess'));
    } catch (err) {
      console.error('Error uploading file:', err);
      toast.error(t('files.uploadError'));
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleDeleteFile(fileId: number) {
    if (!agent) return;
    setDeletingFileId(fileId);
    try {
      await apiClient.deleteProfessorAgentFile(agent.id, fileId);
      setAgentFiles(prev => prev.filter(f => f.id !== fileId));
      toast.success(t('files.deleteSuccess'));
    } catch (err) {
      console.error('Error deleting file:', err);
      toast.error(t('files.deleteError'));
    } finally {
      setDeletingFileId(null);
    }
  }

  function formatFileSize(bytes?: number): string {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function getLanguageLabel(lang: string) {
    if (lang === 'pt-br') return t('agentInfo.languagePortuguese');
    if (lang === 'en') return t('agentInfo.languageEnglish');
    return t('agentInfo.languageSpanish');
  }

  const header = (
    <PageHeader
      title={t('title')}
      description={t('description')}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && (
            <div className="w-64">
              <UniversityCombobox
                required
                excludeCodes={NO_CLASSES_CODES}
                value={effectiveUniversityId}
                selectedLabel={adminUniversity?.name}
                onValueChange={(val, option) => {
                  if (!val || !option) return;
                  setAdminUniversity({ id: val, name: option.label });
                  setUniversityId(val);
                }}
                placeholder={t('open.universityPlaceholder')}
                aria-label={t('open.universityPlaceholder')}
              />
            </div>
          )}
          {!isSuperAdmin && universityOptions.length > 1 && (
            <div className="w-64">
              <Combobox
                options={universityOptions}
                value={effectiveUniversityId}
                onValueChange={(val) => setUniversityId(val || '')}
                placeholder={t('open.universityPlaceholder')}
              />
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => openStaffWidget({ universityId: effectiveUniversityId ? Number(effectiveUniversityId) : null })}
            disabled={isSuperAdmin && !effectiveUniversityId}
          >
            <ExternalLink className="mr-2 h-4 w-4" />
            {t('open.newTab')}
          </Button>
        </div>
      }
    />
  );

  const widgetFrame = (
    <div
      className="overflow-hidden rounded-xl border bg-card shadow-sm"
      style={{ height: 'calc(100vh - 230px)', minHeight: 560 }}
    >
      {widgetSrc ? (
        <iframe
          src={widgetSrc}
          title={t('open.frameTitle')}
          className="h-full w-full border-0"
          allow="microphone; clipboard-write; clipboard-read; autoplay"
        />
      ) : (
        <div className="flex h-full items-center justify-center">
          <LoadingSpinner size="xl" className="text-primary" />
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-6">
      {header}
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" />
        {t('open.testHint')}
      </p>
      {widgetFrame}

      {/* Admin-configured agent: setup details and reference files. */}
      {!loading && agent && (
        <div className="space-y-4 pt-4">
          <h2 className="text-lg font-semibold">{t('open.configTitle')}</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Bot className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <CardTitle>{agent.name}</CardTitle>
                    <CardDescription>{agent.description || t('description')}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      {t('agentInfo.language')}
                    </span>
                    <span>{getLanguageLabel(agent.tutorLanguage)}</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      {t('agentInfo.aiModel')}
                    </span>
                    <span>{agent.aiModelDisplayName || t('agentInfo.defaultModel')}</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      {t('agentInfo.status')}
                    </span>
                    <Badge variant={agent.isActive ? 'default' : 'secondary'} className="w-fit">
                      {agent.isActive ? t('agentInfo.active') : t('agentInfo.inactive')}
                    </Badge>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center">
                      <FileText className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div>
                      <CardTitle>{t('files.title')}</CardTitle>
                      <CardDescription>{t('files.description')}</CardDescription>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingFile}
                  >
                    {uploadingFile ? (
                      <LoadingSpinner size="sm" className="mr-2" />
                    ) : (
                      <Upload className="mr-2 h-4 w-4" />
                    )}
                    {t('files.uploadButton')}
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    accept=".pdf,.txt,.docx,.doc,.pptx,.ppt,.xlsx,.xls"
                    onChange={handleFileUpload}
                  />
                </div>
              </CardHeader>
              <CardContent>
                {agentFiles.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-8 text-center">
                    <FileText className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">{t('files.noFiles')}</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {agentFiles.map((file) => (
                      <div key={file.id} className="flex items-center justify-between rounded-lg border px-4 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{file.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {file.fileType.toUpperCase()}
                              {file.fileSize ? ` · ${formatFileSize(file.fileSize)}` : ''}
                              {file.processingStatus === 'pending' && (
                                <span className="ml-2 text-amber-500">{t('files.processing')}</span>
                              )}
                            </p>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteFile(file.id)}
                          disabled={deletingFileId === file.id}
                          className="text-destructive hover:text-destructive shrink-0"
                        >
                          {deletingFileId === file.id ? (
                            <LoadingSpinner size="sm" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
