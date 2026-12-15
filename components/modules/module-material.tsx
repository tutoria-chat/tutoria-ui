'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Eye, FileText, Lightbulb, Loader2, RotateCcw, Trash2, Upload, Youtube } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FileUpload } from '@/components/ui/file-upload';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useConfirmDialog } from '@/components/ui/confirm-dialog';
import { apiClient } from '@/lib/api';
import { isValidYouTubeUrl } from '@/lib/utils';
import type { File as FileType } from '@/lib/types';

const MAX_SIZE_MB = 10;
const ALLOWED_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];

export const isYouTubeFile = (file: FileType) => file.sourceType === 'youtube' || file.fileType === 'video/youtube';

/** Loads a module's files (the assistant's knowledge for that module). */
export function useModuleFiles(moduleId: number | null, enabled = true) {
  const [files, setFiles] = useState<FileType[]>([]);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    if (!moduleId || !enabled) return;
    setLoading(true);
    try {
      const res = await apiClient.getFiles({ moduleId, page: 1, size: 100 } as Parameters<typeof apiClient.getFiles>[0]);
      setFiles(res.items || []);
    } catch {
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }, [moduleId, enabled]);
  useEffect(() => { void load(); }, [load]);

  // While a file is queued or processing, check again every few seconds so "Na fila" turns into
  // "Pronto" (or "Falhou") without a reload.
  const busy = files.some((f) => {
    const s = isYouTubeFile(f) ? f.transcriptionStatus : f.processingStatus;
    return s === 'pending' || s === 'processing';
  });
  useEffect(() => {
    if (!busy || !moduleId || !enabled) return;
    const timer = setInterval(async () => {
      try {
        const res = await apiClient.getFiles({ moduleId, page: 1, size: 100 } as Parameters<typeof apiClient.getFiles>[0]);
        setFiles(res.items || []);
      } catch {
        // keep the last known list
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [busy, moduleId, enabled]);

  return { files, loading, reload: load, setFiles };
}

type Status = 'ready' | 'processing' | 'pending' | 'failed' | 'uploaded';

function fileStatus(file: FileType): Status {
  if (isYouTubeFile(file)) {
    switch (file.transcriptionStatus) {
      case 'completed': return 'ready';
      case 'failed': return 'failed';
      case 'processing': return 'processing';
      default: return 'pending';
    }
  }
  switch (file.processingStatus) {
    case 'ready': return 'ready';
    case 'failed': return 'failed';
    case 'processing': return 'processing';
    case 'pending': return 'pending';
    default: return 'uploaded';
  }
}

/** Summary used by the collapsed module card: is the assistant's knowledge in sync? */
export function materialSyncState(files: FileType[]): 'empty' | 'ready' | 'syncing' | 'failed' {
  if (files.length === 0) return 'empty';
  const states = files.map(fileStatus);
  if (states.includes('failed')) return 'failed';
  if (states.some((s) => s === 'processing' || s === 'pending')) return 'syncing';
  return 'ready';
}

interface ModuleMaterialProps {
  moduleId: number;
  canEdit: boolean;
  files: FileType[];
  loading: boolean;
  onChanged: () => void;
  /** Open these dialogs from outside (the module's "Adicionar" menu). */
  uploadOpen?: boolean;
  onUploadOpenChange?: (open: boolean) => void;
  youtubeOpen?: boolean;
  onYoutubeOpenChange?: (open: boolean) => void;
}

/**
 * The module's material: files and YouTube videos the assistant answers from, with their
 * processing state. Upload, add video, view, retry and delete happen right here.
 */
export function ModuleMaterial({
  moduleId,
  canEdit,
  files,
  loading,
  onChanged,
  uploadOpen,
  onUploadOpenChange,
  youtubeOpen,
  onYoutubeOpenChange,
}: ModuleMaterialProps) {
  const t = useTranslations('modules.detail');
  const tw = useTranslations('moduleWorkspace.material');
  const tCommon = useTranslations('common');
  const { confirm, dialog: confirmDialog } = useConfirmDialog();

  const [uploadOpenLocal, setUploadOpenLocal] = useState(false);
  const [youtubeOpenLocal, setYoutubeOpenLocal] = useState(false);
  const isUploadOpen = uploadOpen ?? uploadOpenLocal;
  const setUploadOpen = onUploadOpenChange ?? setUploadOpenLocal;
  const isYoutubeOpen = youtubeOpen ?? youtubeOpenLocal;
  const setYoutubeOpen = onYoutubeOpenChange ?? setYoutubeOpenLocal;

  const [selectedFiles, setSelectedFiles] = useState<globalThis.File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [youtubeName, setYoutubeName] = useState('');
  const [youtubeLanguage, setYoutubeLanguage] = useState('pt-br');
  const [youtubeError, setYoutubeError] = useState<string | null>(null);
  const [addingVideo, setAddingVideo] = useState(false);
  const [retrying, setRetrying] = useState<number | null>(null);
  const [viewer, setViewer] = useState<{ url: string; name: string } | null>(null);

  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFiles.length === 0) { setUploadError(t('fileSelectError')); return; }
    for (const file of selectedFiles) {
      if (file.size > MAX_SIZE_MB * 1024 * 1024) { setUploadError(`${file.name}: ${t('fileTooLarge')}`); return; }
      if (!ALLOWED_TYPES.includes(file.type)) { setUploadError(`${file.name}: ${t('fileTypeNotSupported')}`); return; }
    }
    setUploading(true);
    setUploadError(null);
    const failed: string[] = [];
    for (const file of selectedFiles) {
      try {
        const data = new FormData();
        data.append('File', file);
        await apiClient.uploadFile(data, moduleId, file.name);
      } catch {
        failed.push(file.name);
      }
    }
    setUploading(false);
    onChanged();
    if (failed.length === 0) {
      setSelectedFiles([]);
      setUploadOpen(false);
      toast.success(t('fileUploadSuccess'), { description: tw('uploaded', { count: selectedFiles.length }) });
    } else {
      setUploadError(`${t('fileUploadError')}: ${failed.join(', ')}`);
    }
  };

  const addVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidYouTubeUrl(youtubeUrl)) { setYoutubeError(t('invalidYoutubeUrl')); return; }
    setAddingVideo(true);
    setYoutubeError(null);
    try {
      const result = await apiClient.addYoutubeVideo({
        youtubeUrl: youtubeUrl.trim(),
        moduleId,
        language: youtubeLanguage,
        name: youtubeName.trim() || undefined,
      });
      setYoutubeUrl('');
      setYoutubeName('');
      setYoutubeOpen(false);
      if (result.status === 'already_exists') toast.info(t('youtubeVideoAlreadyExists'));
      else toast.success(t('youtubeVideoAdded'), { description: t('youtubeVideoAddedDesc') });
      onChanged();
    } catch (err) {
      setYoutubeError(`${t('youtubeError')}: ${err instanceof Error ? err.message : tCommon('error')}`);
    } finally {
      setAddingVideo(false);
    }
  };

  const retry = async (file: FileType) => {
    setRetrying(file.id);
    try {
      await apiClient.reprocessFile(file.id);
      toast.success(tw('retryQueued'));
      onChanged();
    } catch {
      toast.error(tw('retryError'));
    } finally {
      setRetrying(null);
    }
  };

  const remove = (file: FileType) =>
    confirm({
      title: t('columns.deleteFileTitle'),
      description: t('columns.deleteFileDescription'),
      variant: 'destructive',
      confirmText: tCommon('buttons.delete'),
      cancelText: tCommon('buttons.cancel'),
      onConfirm: async () => {
        try {
          await apiClient.deleteFile(file.id);
          toast.success(t('fileDeleteSuccess'));
          onChanged();
        } catch {
          toast.error(t('fileDeleteError'));
        }
      },
    });

  const view = async (file: FileType) => {
    try {
      if (isYouTubeFile(file)) {
        const url = file.sourceUrl || (await apiClient.getFile(file.id)).sourceUrl;
        const id = url?.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/)?.[1];
        if (id) setViewer({ url: `https://www.youtube.com/embed/${id}`, name: file.name || 'YouTube' });
        else toast.error(t('viewError'));
        return;
      }
      const { downloadUrl } = await apiClient.getFileDownloadUrl(file.id);
      setViewer({ url: downloadUrl, name: file.fileName || file.name });
    } catch {
      toast.error(t('viewError'));
    }
  };

  const statusBadge = (file: FileType) => {
    const status = fileStatus(file);
    const label = tw(`status.${status}`);
    const cls: Record<Status, string> = {
      ready: 'border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400',
      processing: 'border-sky-300 text-sky-700 dark:border-sky-800 dark:text-sky-400',
      pending: 'border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-400',
      failed: 'border-red-300 text-red-700 dark:border-red-800 dark:text-red-400',
      uploaded: 'text-muted-foreground',
    };
    return (
      <Badge variant="outline" className={`shrink-0 text-xs ${cls[status]}`}>
        {status === 'processing' && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
        {label}
      </Badge>
    );
  };

  return (
    <div className="space-y-2">
      {loading && files.length === 0 ? (
        <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> {tCommon('loading')}
        </div>
      ) : files.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">{tw('empty')}</p>
      ) : (
        <ul className="divide-y rounded-lg border" aria-label={tw('listLabel')}>
          {files.map((file) => {
            const youtube = isYouTubeFile(file);
            const name = file.fileName || file.name;
            const failed = fileStatus(file) === 'failed';
            return (
              <li key={file.id} className="flex items-center gap-3 px-3 py-2">
                <span className={youtube ? 'text-red-600' : 'text-sky-600'}>
                  {youtube ? <Youtube className="h-4 w-4" aria-hidden /> : <FileText className="h-4 w-4" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm" title={name}>{name}</span>
                {statusBadge(file)}
                {failed && canEdit && (
                  <Button variant="ghost" size="sm" onClick={() => retry(file)} disabled={retrying === file.id} aria-label={tw('retryFor', { name })}>
                    {retrying === file.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => view(file)} aria-label={tw('viewFor', { name })}>
                  <Eye className="h-4 w-4" />
                </Button>
                {canEdit && (
                  <Button variant="ghost" size="sm" onClick={() => remove(file)} aria-label={tw('deleteFor', { name })}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={isUploadOpen} onOpenChange={(open) => !uploading && setUploadOpen(open)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t('uploadFile')}</DialogTitle>
            <DialogDescription>{tw('uploadHelp')}</DialogDescription>
          </DialogHeader>
          <form onSubmit={upload} className="space-y-4">
            <FileUpload
              onFileSelect={setSelectedFiles}
              disabled={uploading}
              selectedFiles={selectedFiles}
              multiple
              maxSizeMB={MAX_SIZE_MB}
              translations={{
                clickToSelect: t('fileUpload.clickToSelect'),
                supportedFormats: t('fileUpload.supportedFormats'),
                maxSize: t('fileUpload.maxSize', { maxSizeMB: MAX_SIZE_MB }),
                filesSelected: tw('selected', { count: selectedFiles.length }),
              }}
            />
            {uploadError && <p className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">{uploadError}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setUploadOpen(false)} disabled={uploading}>{tCommon('buttons.cancel')}</Button>
              <Button type="submit" disabled={uploading || selectedFiles.length === 0}>
                {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                {uploading ? t('uploading') : t('uploadButton')}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isYoutubeOpen} onOpenChange={(open) => !addingVideo && setYoutubeOpen(open)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t('addYoutubeVideo')}</DialogTitle>
            <DialogDescription className="flex items-start gap-2">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden />
              {tw('youtubeHelp')}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={addVideo} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor={`yt-url-${moduleId}`} className="text-sm font-medium">{t('youtubeUrl')}</label>
              <input
                id={`yt-url-${moduleId}`}
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                disabled={addingVideo}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`yt-name-${moduleId}`} className="text-sm font-medium">{t('videoName')} ({t('optional')})</label>
              <input
                id={`yt-name-${moduleId}`}
                value={youtubeName}
                onChange={(e) => setYoutubeName(e.target.value)}
                placeholder={t('videoNamePlaceholder')}
                disabled={addingVideo}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`yt-lang-${moduleId}`} className="text-sm font-medium">{t('videoLanguage')}</label>
              <select
                id={`yt-lang-${moduleId}`}
                value={youtubeLanguage}
                onChange={(e) => setYoutubeLanguage(e.target.value)}
                disabled={addingVideo}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="pt-br">{t('languagePortuguese')}</option>
                <option value="en">{t('languageEnglish')}</option>
                <option value="es">{t('languageSpanish')}</option>
              </select>
            </div>
            {youtubeError && <p className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">{youtubeError}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setYoutubeOpen(false)} disabled={addingVideo}>{tCommon('buttons.cancel')}</Button>
              <Button type="submit" disabled={addingVideo || !youtubeUrl.trim()}>
                {addingVideo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Youtube className="mr-2 h-4 w-4" />}
                {addingVideo ? t('processing') : t('addVideoButton')}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!viewer} onOpenChange={(open) => !open && setViewer(null)}>
        <DialogContent className={viewer?.url.includes('youtube.com/embed') ? '!w-[90vw] !max-w-[1200px] flex flex-col !p-0' : '!h-[92vh] !w-[95vw] !max-w-[95vw] flex flex-col !p-0'}>
          <DialogHeader className="shrink-0 px-6 pb-2 pt-6">
            <DialogTitle className="text-lg">{viewer?.name}</DialogTitle>
          </DialogHeader>
          <div className={viewer?.url.includes('youtube.com/embed') ? 'px-6 pb-6' : 'flex-1 overflow-hidden px-6 pb-6'}>
            {viewer && (
              <iframe
                src={viewer.url}
                title={viewer.name}
                className={`w-full rounded-md border ${viewer.url.includes('youtube.com/embed') ? 'aspect-video' : 'h-full'}`}
                allowFullScreen={viewer.url.includes('youtube.com/embed')}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </div>
  );
}
