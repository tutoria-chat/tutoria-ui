'use client';

import { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { ExamReviewWindow } from '@/components/courses/provas/review/exam-review-window';

function ReviewPageContent() {
  const t = useTranslations('provas.review');
  const params = useParams();
  const searchParams = useSearchParams();
  const examId = Number(params.examId);
  const attemptParam = Number(searchParams.get('attempt'));
  const initialAttemptId = Number.isInteger(attemptParam) && attemptParam > 0 ? attemptParam : null;

  if (!Number.isInteger(examId) || examId <= 0) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-sm text-destructive">
        {t('loadError')}
      </div>
    );
  }

  return <ExamReviewWindow key={examId} examId={examId} initialAttemptId={initialAttemptId} />;
}

export default function ExamReviewPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <LoadingSpinner size="xl" className="text-primary" />
        </div>
      }
    >
      <ReviewPageContent />
    </Suspense>
  );
}
