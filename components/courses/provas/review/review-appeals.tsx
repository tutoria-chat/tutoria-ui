'use client';

/**
 * Contestações of the attempt under review (every institution). The professor
 * reads each appeal and answers it; changing a grade goes through the existing
 * "Reabrir correção" flow.
 */
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2, MessageSquareWarning, Send } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { apiClient } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { ExamAppeal } from '@/lib/types';
import { formatExamDateTime } from '../exam-utils';
import { toast } from './review-toast';
import { apiMessage } from './review-window';

const MAX_RESPONSE = 2000;

interface ReviewAppealsProps {
  examId: number;
  appeals: ExamAppeal[];
  onResponded: (appeal: ExamAppeal) => void;
}

export function ReviewAppeals({ examId, appeals, onResponded }: ReviewAppealsProps) {
  const t = useTranslations('provas.review.appeals');
  const openCount = appeals.filter((a) => a.status === 'open').length;

  if (appeals.length === 0) return null;

  return (
    <section
      className={cn(
        'space-y-3 rounded-lg border p-4',
        openCount > 0 ? 'border-orange-300 bg-orange-50/40 dark:border-orange-900 dark:bg-orange-950/10' : 'bg-card',
      )}
      aria-labelledby="appeals-title"
    >
      <div className="space-y-0.5">
        <h3 id="appeals-title" className="flex items-center gap-1.5 text-sm font-semibold">
          <MessageSquareWarning className="h-4 w-4" />
          {t('title', { count: appeals.length })}
        </h3>
        <p className="text-xs text-muted-foreground">{t('reopenNote')}</p>
      </div>
      <ul className="space-y-3">
        {appeals.map((appeal) => (
          <AppealItem key={appeal.id} examId={examId} appeal={appeal} onResponded={onResponded} />
        ))}
      </ul>
    </section>
  );
}

function AppealItem({ examId, appeal, onResponded }: { examId: number; appeal: ExamAppeal; onResponded: (a: ExamAppeal) => void }) {
  const t = useTranslations('provas.review.appeals');
  const locale = useLocale();
  const [response, setResponse] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOpen = appeal.status === 'open';
  const responseId = `appeal-response-${appeal.id}`;

  const send = async () => {
    const text = response.trim();
    if (!text) return;
    setSending(true);
    setError(null);
    try {
      const saved = await apiClient.respondExamAppeal(examId, appeal.id, text);
      toast.success(t('respondedToast'));
      setResponse('');
      onResponded(saved ?? { ...appeal, status: 'answered', response: text, respondedAt: new Date().toISOString() });
    } catch (err) {
      console.error('Appeal response failed:', err);
      setError(apiMessage(err, t('respondError')));
    } finally {
      setSending(false);
    }
  };

  return (
    <li className="space-y-2 rounded-md border bg-background p-3 text-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary" className="text-xs">
          {appeal.questionPosition != null ? t('aboutQuestion', { position: appeal.questionPosition }) : t('aboutExam')}
        </Badge>
        <Badge
          variant="outline"
          className={cn(
            'text-xs border-transparent',
            isOpen
              ? 'bg-orange-100 text-orange-900 dark:bg-orange-950/40 dark:text-orange-200'
              : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200',
          )}
        >
          {isOpen ? t('statusOpen') : t('statusAnswered')}
        </Badge>
        <span className="text-xs text-muted-foreground">{t('sentAt', { time: formatExamDateTime(appeal.createdAt, locale) })}</span>
      </div>
      <p className="whitespace-pre-wrap break-words">{appeal.message}</p>

      {isOpen ? (
        <div className="space-y-1.5">
          <label htmlFor={responseId} className="text-xs font-medium text-muted-foreground">{t('responseLabel')}</label>
          <Textarea
            id={responseId}
            value={response}
            onChange={(e) => setResponse(e.target.value)}
            placeholder={t('responsePlaceholder')}
            maxLength={MAX_RESPONSE}
            rows={3}
            className="text-sm"
          />
          <div className="flex items-center justify-between gap-2">
            {error ? <p className="text-xs text-destructive">{error}</p> : <span />}
            <Button type="button" size="sm" onClick={() => void send()} disabled={sending || !response.trim()}>
              {sending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Send className="mr-1.5 h-4 w-4" />}
              {t('respond')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-md border-l-2 border-emerald-400 bg-muted/40 px-3 py-2">
          <p className="text-xs font-medium text-muted-foreground">
            {t('yourResponse')}
            {appeal.respondedAt && ` · ${t('respondedAt', { time: formatExamDateTime(appeal.respondedAt, locale) })}`}
          </p>
          <p className="whitespace-pre-wrap break-words">{appeal.response}</p>
        </div>
      )}
    </li>
  );
}
