'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  ArrowDown,
  ArrowUp,
  Bot,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Copy,
  FileText,
  Link2,
  GripVertical,
  KeyRound,
  MoreHorizontal,
  Plus,
  Settings2,
  Upload,
  Youtube,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ModuleMaterial, useModuleFiles } from '@/components/modules/module-material';
import { studentLink, type ModulePanelTab } from '@/components/modules/module-panel';
import { apiClient } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Assignment, ExamListItem, Module, ModuleAccessToken } from '@/lib/types';

interface ModuleOutlineProps {
  courseId: number;
  modules: Module[];
  exams: ExamListItem[];
  assignments: Assignment[];
  courseDefault: string | null;
  /** From the course assistant endpoint (the module list has no instructions); null = unknown. */
  ownInstructionsById: Map<number, boolean> | null;
  canEdit: boolean;
  hasExams: boolean;
  hasAssignments: boolean;
  onOpenPanel: (moduleId: number, tab: ModulePanelTab) => void;
  onCreateModule: () => void;
  onAddTask: (moduleId: number) => void;
  onAddExam: (moduleId: number) => void;
  onOpenExam: (examId: number) => void;
  onOpenTasks: () => void;
  /** Something about the modules changed (order, files…): refresh counts. */
  onChanged: () => void;
  /** Expand and scroll to this module (old /modules/{id} links). */
  focusModuleId?: number | null;
  /** Module open in the docked panel: highlighted in the list. */
  selectedModuleId?: number | null;
  /** 2 = two columns on very wide screens (nothing docked beside the outline). */
  columns?: 1 | 2;
}

const byPosition = (a: Module, b: Module) => (a.position ?? 0) - (b.position ?? 0) || a.name.localeCompare(b.name);

/**
 * The course outline (Conteúdo): one card per module. A module is the unit of the
 * assistant for add-on institutions (its material is what the assistant knows, it has its own
 * instructions and access) and the unit of the outline for AVA institutions. Everything a
 * professor does on a module starts here, without leaving the discipline.
 */
export function ModuleOutline(props: ModuleOutlineProps) {
  const { courseId, modules, canEdit, onCreateModule } = props;
  const t = useTranslations('moduleWorkspace.outline');
  const [order, setOrder] = useState<Module[]>(() => [...modules].sort(byPosition));
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set(modules.length <= 2 ? modules.map((m) => m.id) : []));
  const [initialized, setInitialized] = useState(modules.length > 0);
  const [dragId, setDragId] = useState<number | null>(null);

  useEffect(() => {
    setOrder([...modules].sort(byPosition));
    // Small courses open fully on first load, so the material is one glance away.
    if (!initialized && modules.length > 0) {
      setInitialized(true);
      if (modules.length <= 2) setExpanded(new Set(modules.map((m) => m.id)));
    }
  }, [modules, initialized]);

  const focusModuleId = props.focusModuleId;
  useEffect(() => {
    if (!focusModuleId || !modules.some((m) => m.id === focusModuleId)) return;
    setExpanded((prev) => new Set(prev).add(focusModuleId));
    requestAnimationFrame(() => document.getElementById(`module-card-${focusModuleId}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  }, [focusModuleId, modules]);

  const toggle = (id: number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const persist = async (next: Module[], previous: Module[]) => {
    setOrder(next);
    try {
      await apiClient.reorderModules(courseId, next.map((m) => m.id));
      props.onChanged();
    } catch {
      setOrder(previous);
      toast.error(t('reorderError'));
    }
  };

  const move = (id: number, delta: number) => {
    const index = order.findIndex((m) => m.id === id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= order.length) return;
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    void persist(next, order);
  };

  const dropOn = (targetId: number) => {
    if (dragId === null || dragId === targetId) return;
    const from = order.findIndex((m) => m.id === dragId);
    const to = order.findIndex((m) => m.id === targetId);
    const next = [...order];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setDragId(null);
    void persist(next, order);
  };

  if (order.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-10 text-center">
        <FileText className="mx-auto h-8 w-8 text-muted-foreground" />
        <p className="mt-3 font-medium">{t('emptyTitle')}</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{t('emptyHelp')}</p>
        {canEdit && (
          <Button className="mt-4" onClick={onCreateModule}>
            <Plus className="mr-2 h-4 w-4" />
            {t('newModule')}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t('summary', { count: order.length })}</p>
        <div className="flex gap-2">
          {order.length > 1 && (
            <Button variant="ghost" size="sm" onClick={() => setExpanded(expanded.size === order.length ? new Set() : new Set(order.map((m) => m.id)))}>
              {expanded.size === order.length ? t('collapseAll') : t('expandAll')}
            </Button>
          )}
          {canEdit && (
            <Button size="sm" onClick={onCreateModule}>
              <Plus className="mr-2 h-4 w-4" />
              {t('newModule')}
            </Button>
          )}
        </div>
      </div>
      <ol
        className={cn('grid items-start gap-2', props.columns === 2 && 'min-[1800px]:grid-cols-2')}
        aria-label={t('listLabel')}
      >
        {order.map((module, index) => (
          <ModuleCard
            key={module.id}
            {...props}
            module={module}
            index={index}
            total={order.length}
            expanded={expanded.has(module.id)}
            onToggle={() => toggle(module.id)}
            onMove={(delta) => move(module.id, delta)}
            dragging={dragId === module.id}
            onDragStart={() => setDragId(module.id)}
            onDragEnd={() => setDragId(null)}
            onDrop={() => dropOn(module.id)}
          />
        ))}
      </ol>
    </div>
  );
}

function ModuleCard({
  module,
  index,
  total,
  expanded,
  onToggle,
  onMove,
  dragging,
  onDragStart,
  onDragEnd,
  onDrop,
  exams,
  assignments,
  courseDefault,
  ownInstructionsById,
  canEdit,
  hasExams,
  hasAssignments,
  onOpenPanel,
  onAddTask,
  onAddExam,
  onOpenExam,
  onOpenTasks,
  onChanged,
  selectedModuleId,
}: ModuleOutlineProps & {
  module: Module;
  index: number;
  total: number;
  expanded: boolean;
  onToggle: () => void;
  onMove: (delta: number) => void;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDrop: () => void;
}) {
  const t = useTranslations('moduleWorkspace.outline');
  const { files, loading, reload } = useModuleFiles(module.id, expanded);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [youtubeOpen, setYoutubeOpen] = useState(false);
  const [dropTarget, setDropTarget] = useState(false);

  const moduleExams = useMemo(() => exams.filter((e) => e.moduleId === module.id), [exams, module.id]);
  const moduleTasks = useMemo(() => assignments.filter((a) => a.moduleId === module.id), [assignments, module.id]);
  const filesCount = expanded && !loading ? files.length : module.filesCount ?? 0;
  const known = ownInstructionsById?.has(module.id) || module.systemPrompt !== undefined;
  const ownInstructions = ownInstructionsById?.get(module.id) ?? (module.systemPrompt ?? '').trim().length > 0;
  const keys = module.tokensCount ?? 0;

  const summary = [
    t('files', { count: filesCount }),
    moduleExams.length ? t('exams', { count: moduleExams.length }) : null,
    moduleTasks.length ? t('tasks', { count: moduleTasks.length }) : null,
  ].filter(Boolean).join(' · ');

  // The last step of the flow (send the module to the students) is one click from the outline.
  const [copying, setCopying] = useState(false);
  const copyStudentLink = async () => {
    setCopying(true);
    try {
      const res = await apiClient.getModuleTokens({ moduleId: module.id, page: 1, size: 100 } as Parameters<typeof apiClient.getModuleTokens>[0]);
      const active = (res.items as ModuleAccessToken[]).find((k) => k.isActive);
      if (!active) {
        onOpenPanel(module.id, 'access');
        return;
      }
      await navigator.clipboard.writeText(studentLink(active.token));
      toast.success(t('linkCopied'));
    } catch {
      toast.error(t('linkCopyError'));
    } finally {
      setCopying(false);
    }
  };

  const assistantLabel = ownInstructions ? t('assistantOwn') : courseDefault?.trim() ? t('assistantCourse') : t('assistantNone');
  const bodyId = `module-body-${module.id}`;

  return (
    <li
      id={`module-card-${module.id}`}
      className={cn(
        'scroll-mt-24 rounded-lg border bg-card transition-shadow',
        selectedModuleId === module.id && 'border-primary/70 ring-1 ring-primary/40',
        dragging && 'opacity-50',
        dropTarget && 'ring-2 ring-primary',
      )}
      onDragOver={(e) => { if (canEdit) { e.preventDefault(); setDropTarget(true); } }}
      onDragLeave={() => setDropTarget(false)}
      onDrop={(e) => { e.preventDefault(); setDropTarget(false); onDrop(); }}
    >
      <div className="@container flex items-center gap-2 px-3 py-2.5">
        {canEdit && total > 1 && (
          <span
            draggable
            onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart(); }}
            onDragEnd={onDragEnd}
            className="hidden cursor-grab text-muted-foreground hover:text-foreground sm:block"
            title={t('dragHint')}
            aria-hidden
          >
            <GripVertical className="h-4 w-4" />
          </span>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={bodyId}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {expanded ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
          <span className="min-w-0">
            <span className="block truncate font-semibold">{module.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{summary}</span>
          </span>
        </button>
        <div className="hidden shrink-0 items-center gap-2 @3xl:flex">
          {known && (
            <Badge variant="outline" className={cn('gap-1 text-xs', ownInstructions || courseDefault?.trim() ? 'text-foreground' : 'text-muted-foreground')}>
              <Bot className="h-3 w-3" aria-hidden />
              {assistantLabel}
            </Badge>
          )}
        </div>
        {keys > 0 ? (
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={copyStudentLink}
            disabled={copying}
            aria-label={t('copyLinkFor', { name: module.name })}
          >
            <Copy className="h-4 w-4 @md:mr-1.5" />
            <span className="hidden @md:inline">{t('copyLink')}</span>
          </Button>
        ) : canEdit ? (
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-400"
            onClick={() => onOpenPanel(module.id, 'access')}
            aria-label={t('createLinkFor', { name: module.name })}
          >
            <Link2 className="h-4 w-4 @md:mr-1.5" />
            <span className="hidden @md:inline">{t('createLink')}</span>
          </Button>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={() => onOpenPanel(module.id, 'assistant')}
          aria-label={t('configureFor', { name: module.name })}
        >
          <Settings2 className="h-4 w-4 @2xl:mr-1.5" />
          <span className="hidden @2xl:inline">{t('configure')}</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="shrink-0" aria-label={t('moreFor', { name: module.name })}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onOpenPanel(module.id, 'assistant')}><Bot className="mr-2 h-4 w-4" />{t('menu.assistant')}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onOpenPanel(module.id, 'access')}><KeyRound className="mr-2 h-4 w-4" />{t('menu.access')}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onOpenPanel(module.id, 'general')}><Settings2 className="mr-2 h-4 w-4" />{t('menu.general')}</DropdownMenuItem>
            {canEdit && total > 1 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={index === 0} onSelect={() => onMove(-1)}><ArrowUp className="mr-2 h-4 w-4" />{t('menu.moveUp')}</DropdownMenuItem>
                <DropdownMenuItem disabled={index === total - 1} onSelect={() => onMove(1)}><ArrowDown className="mr-2 h-4 w-4" />{t('menu.moveDown')}</DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {expanded && (
        <div
          id={bodyId}
          className={cn(
            'grid gap-5 border-t px-3 py-3 sm:px-4',
            (moduleExams.length > 0 || moduleTasks.length > 0) && '2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]',
          )}
        >
          <section className="min-w-0 space-y-2" aria-labelledby={`material-${module.id}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id={`material-${module.id}`} className="text-sm font-semibold">{t('materialTitle')}</h3>
              {canEdit && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm" variant="outline">
                      <Plus className="mr-1.5 h-4 w-4" />
                      {t('add')}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setUploadOpen(true)}><Upload className="mr-2 h-4 w-4" />{t('addFile')}</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setYoutubeOpen(true)}><Youtube className="mr-2 h-4 w-4" />{t('addVideo')}</DropdownMenuItem>
                    {(hasAssignments || hasExams) && <DropdownMenuSeparator />}
                    {hasAssignments && <DropdownMenuItem onSelect={() => onAddTask(module.id)}><FileText className="mr-2 h-4 w-4" />{t('addTask')}</DropdownMenuItem>}
                    {hasExams && <DropdownMenuItem onSelect={() => onAddExam(module.id)}><ClipboardCheck className="mr-2 h-4 w-4" />{t('addExam')}</DropdownMenuItem>}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{t('materialHelp')}</p>
            <ModuleMaterial
              moduleId={module.id}
              canEdit={canEdit}
              files={files}
              loading={loading}
              onChanged={() => { void reload(); onChanged(); }}
              uploadOpen={uploadOpen}
              onUploadOpenChange={setUploadOpen}
              youtubeOpen={youtubeOpen}
              onYoutubeOpenChange={setYoutubeOpen}
            />
          </section>

          {(moduleExams.length > 0 || moduleTasks.length > 0) && (
            <section className="min-w-0 space-y-2" aria-labelledby={`activities-${module.id}`}>
              <h3 id={`activities-${module.id}`} className="text-sm font-semibold">{t('activitiesTitle')}</h3>
              <ul className="divide-y rounded-lg border">
                {moduleTasks.map((task) => (
                  <li key={`task-${task.id}`}>
                    <button type="button" onClick={onOpenTasks} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <FileText className="h-4 w-4 text-muted-foreground" aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{task.title}</span>
                      <Badge variant="secondary" className="text-xs">{t('taskBadge')}</Badge>
                      {!task.isPublished && <Badge variant="outline" className="text-xs">{t('draft')}</Badge>}
                    </button>
                  </li>
                ))}
                {moduleExams.map((exam) => (
                  <li key={`exam-${exam.id}`}>
                    <button type="button" onClick={() => onOpenExam(exam.id)} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <ClipboardCheck className="h-4 w-4 text-muted-foreground" aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{exam.title}</span>
                      <Badge variant="secondary" className="text-xs">{t('examBadge')}</Badge>
                      {!exam.isVisible && <Badge variant="outline" className="text-xs">{t('hidden')}</Badge>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </li>
  );
}
