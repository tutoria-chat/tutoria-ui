'use client';

import React, { useState, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { PageHeader } from '@/components/layout/page-header';
import { CourseForm } from '@/components/forms/course-form';
import Link from 'next/link';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { useCanCreateCourse } from '@/lib/hooks/use-institution';
import { invalidateStaffHome } from '@/lib/hooks/use-staff-home';
import { useAuth } from '@/components/auth/auth-provider';
import { apiClient } from '@/lib/api';
import type { CourseCreate, CourseUpdate, BreadcrumbItem } from '@/lib/types';

export default function CreateCoursePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const t = useTranslations('courses.create');
  const tCommon = useTranslations('common');
  const tWorkspace = useTranslations('courseWorkspace');
  const { canCreate, loading: checkingPermission } = useCanCreateCourse();

  const universityIdParam = searchParams.get('universityId');
  const initialUniversityId = universityIdParam ? Number(universityIdParam) : undefined;

  // Captured from CourseForm when the user picks professors
  const selectedProfessorIds = useRef<number[]>([]);

  const breadcrumbs: BreadcrumbItem[] = [
    { label: tCommon('breadcrumbs.courses'), href: '/courses' },
    { label: t('createCourse'), isCurrentPage: true }
  ];

  const handleSubmit = async (data: CourseCreate | CourseUpdate) => {
    setIsLoading(true);
    try {
      const courseData: CourseCreate = {
        name: data.name || '',
        code: data.code || '',
        description: data.description,
        universityId: 'universityId' in data ? data.universityId : user?.universityId || 1,
        majorIds: 'majorIds' in data ? data.majorIds : undefined,
        // These used to be dropped here, so they never reached the API on create.
        externalCourseId: data.externalCourseId,
        titleTracks: data.titleTracks,
        enableEnem: data.enableEnem,
        enemArea: data.enemArea,
        durationMonths: data.durationMonths,
      };

      const newCourse = await apiClient.createCourse(courseData);

      // Assign selected professors (best-effort, non-blocking)
      if (selectedProfessorIds.current.length > 0) {
        await Promise.allSettled(
          selectedProfessorIds.current.map(professorId =>
            apiClient.assignProfessorToCourse(newCourse.id, professorId)
          )
        );
      }

      invalidateStaffHome();
      router.push(`/courses/${newCourse.id}`);
    } catch (error) {
      console.error('Failed to create course:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  if (checkingPermission) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingSpinner size="xl" className="text-primary" />
      </div>
    );
  }

  if (!canCreate) {
    return (
      <Card className="mx-auto mt-10 max-w-lg border-dashed">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <Lock className="h-6 w-6 text-muted-foreground" />
          <h1 className="text-lg font-semibold">{tWorkspace('createNotAllowed.title')}</h1>
          <p className="text-sm text-muted-foreground">{tWorkspace('createNotAllowed.description')}</p>
          <Button variant="outline" asChild>
            <Link href="/courses">{tWorkspace('createNotAllowed.back')}</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <div className="space-y-6">
        <PageHeader
          title={t('title')}
          description={t('description')}
          breadcrumbs={breadcrumbs}
        />

        <div className="flex justify-center">
          <CourseForm
            onSubmit={handleSubmit}
            onCancel={() => router.back()}
            isLoading={isLoading}
            initialUniversityId={initialUniversityId}
            onProfessorsChange={(ids) => { selectedProfessorIds.current = ids; }}
          />
        </div>
      </div>
    </>
  );
}
