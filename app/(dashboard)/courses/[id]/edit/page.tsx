'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MultiSelect } from '@/components/ui/multi-select';
import { FormField, FormItem, FormLabel } from '@/components/ui/form';
import { PageHeader } from '@/components/layout/page-header';
import { AdminProfessorOnly } from '@/components/auth/role-guard';
import { apiClient } from '@/lib/api';
import { ArrowLeft, Loader2 } from 'lucide-react';
import type { Course, CourseUpdate, BreadcrumbItem, University, Major } from '@/lib/types';
import { parseExternalCourseId } from '@/components/forms/course-form';
import { CourseDurationSelect } from '@/components/courses/course-duration-select';

export default function EditCoursePage() {
  const router = useRouter();
  const params = useParams();
  const courseId = Number(params.id);
  const t = useTranslations('courses.edit');
  const tForm = useTranslations('courses.form');
  const tCommon = useTranslations('common');

  const [course, setCourse] = useState<Course | null>(null);
  const [university, setUniversity] = useState<University | null>(null);
  const [originalFormData, setOriginalFormData] = useState<CourseUpdate>({
    name: '',
    code: '',
    description: '',
    externalCourseId: null,
  });
  const [formData, setFormData] = useState<CourseUpdate>({
    name: '',
    code: '',
    description: '',
    externalCourseId: null,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  // What the user typed in "ID da Disciplina na Plataforma" (an id or a URL);
  // parsed into formData.externalCourseId when they leave the field and on save.
  const [externalIdText, setExternalIdText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [majors, setMajors] = useState<Major[]>([]);
  const [selectedMajorIds, setSelectedMajorIds] = useState<string[]>([]);
  const [originalMajorIds, setOriginalMajorIds] = useState<string[]>([]);

  // Check if form has changes
  const hasChanges = () => {
    const majorsChanged =
      selectedMajorIds.length !== originalMajorIds.length ||
      selectedMajorIds.some(id => !originalMajorIds.includes(id));
    return (
      formData.name !== originalFormData.name ||
      formData.code !== originalFormData.code ||
      formData.description !== originalFormData.description ||
      formData.externalCourseId !== originalFormData.externalCourseId ||
      majorsChanged
    );
  };

  const loadCourse = useCallback(async () => {
    setIsLoadingData(true);
    try {
      const data = await apiClient.getCourse(courseId);
      setCourse(data);
      const initialData: CourseUpdate = {
        name: data.name,
        code: data.code,
        description: data.description || '',
        externalCourseId: data.externalCourseId ?? null,
        // Round-tripped unchanged: the API reads a missing enableEnem as "off".
        enableEnem: data.enableEnem ?? false,
        enemArea: data.enemArea ?? null,
        durationMonths: data.durationMonths ?? null,
      };
      setFormData(initialData);
      setExternalIdText(data.externalCourseId ? String(data.externalCourseId) : '');
      setOriginalFormData(initialData);
      // Pre-select the course's current majors
      const currentMajorIds = (data.majors ?? []).map(m => String(m.id));
      setSelectedMajorIds(currentMajorIds);
      setOriginalMajorIds(currentMajorIds);
      // Load university (to check hasAssignments) and its majors list
      if (data.universityId) {
        try {
          const uni = await apiClient.getUniversity(data.universityId);
          setUniversity(uni);
        } catch {
          // Non-critical
        }
        try {
          const list = await apiClient.getUniversityMajors(data.universityId);
          setMajors(list);
        } catch {
          // Non-critical: majors are optional
        }
      }
    } catch (error) {
      console.error('Failed to load course:', error);
      setErrors({ load: t('loadError') });
    } finally {
      setIsLoadingData(false);
    }
  }, [courseId]);

  useEffect(() => {
    loadCourse();
  }, [loadCourse]);

  const breadcrumbs: BreadcrumbItem[] = [
    { label: tCommon('breadcrumbs.courses'), href: '/courses' },
    { label: course?.name || tCommon('loading'), href: `/courses/${courseId}` },
    { label: tCommon('buttons.edit'), isCurrentPage: true }
  ];

  const handleChange = (field: keyof CourseUpdate, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.name?.trim()) {
      newErrors.name = tForm('nameRequired');
    }

    if (!formData.code?.trim()) {
      newErrors.code = tForm('codeRequired');
    }

    const parsedExternalId = parseExternalCourseId(externalIdText);
    if (parsedExternalId && !/^\d+$/.test(parsedExternalId)) {
      newErrors.externalCourseId = tForm('externalCourseIdInvalid');
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setIsLoading(true);
    try {
      const parsedExternalId = parseExternalCourseId(externalIdText);
      await apiClient.updateCourse(courseId, {
        ...formData,
        externalCourseId: /^\d+$/.test(parsedExternalId) ? parseInt(parsedExternalId, 10) : null,
        majorIds: selectedMajorIds.map(Number),
      });
      router.push(`/courses/${courseId}`);
    } catch (error) {
      console.error('Failed to update course:', error);
      setErrors({ submit: t('updateError') });
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoadingData) {
    return (
      <AdminProfessorOnly>
        <div className="space-y-6">
          <div className="flex items-center justify-center h-64">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>
        </div>
      </AdminProfessorOnly>
    );
  }

  if (errors.load) {
    return (
      <AdminProfessorOnly>
        <div className="space-y-6">
          <PageHeader
            title={tCommon('error')}
            description={t('loadErrorDesc')}
            breadcrumbs={breadcrumbs}
          />
          <Card>
            <CardContent className="pt-6">
              <p className="text-destructive">{errors.load}</p>
              <Button onClick={() => router.back()} className="mt-4">
                {t('back')}
              </Button>
            </CardContent>
          </Card>
        </div>
      </AdminProfessorOnly>
    );
  }

  return (
    <AdminProfessorOnly>
      <div className="space-y-6">
        <PageHeader
          title={t('title')}
          description={t('description', { name: course?.name || '' })}
          breadcrumbs={breadcrumbs}
          actions={
            <Button
              variant="outline"
              onClick={() => router.back()}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              {t('back')}
            </Button>
          }
        />

        <div>
          <Card className="max-w-6xl w-full">
            <CardHeader>
              <CardTitle>{t('courseInfo')}</CardTitle>
            </CardHeader>
            <CardContent>
            <form onSubmit={handleSubmit} className="grid gap-x-6 gap-y-4 lg:grid-cols-2 lg:[&>*:has(textarea)]:col-span-2 lg:[&>*:last-child]:col-span-2 lg:[&>p]:col-span-2">
              <div>
                <label htmlFor="name" className="block text-sm font-medium mb-1">
                  {t('nameLabel')}
                </label>
                <Input
                  id="name"
                  type="text"
                  value={formData.name}
                  onChange={(e) => handleChange('name', e.target.value)}
                  placeholder={t('namePlaceholder')}
                  className={errors.name ? 'border-destructive' : ''}
                />
                {errors.name && (
                  <p className="text-sm text-destructive mt-1">{errors.name}</p>
                )}
              </div>

              <div>
                <label htmlFor="code" className="block text-sm font-medium mb-1">
                  {t('codeLabel')}
                </label>
                <Input
                  id="code"
                  type="text"
                  value={formData.code}
                  onChange={(e) => handleChange('code', e.target.value)}
                  placeholder={t('codePlaceholder')}
                  className={errors.code ? 'border-destructive' : ''}
                />
                {errors.code && (
                  <p className="text-sm text-destructive mt-1">{errors.code}</p>
                )}
              </div>

              <div>
                <label htmlFor="description" className="block text-sm font-medium mb-1">
                  {t('descriptionLabel')}
                </label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => handleChange('description', e.target.value)}
                  placeholder={t('descriptionPlaceholder')}
                  rows={4}
                />
              </div>

              {university?.hasAssignments && (
                <div>
                  <label htmlFor="externalCourseId" className="block text-sm font-medium mb-1">
                    {tForm('externalCourseIdLabel')}
                    <span className="ml-1 text-xs font-normal text-muted-foreground">({tForm('optional')})</span>
                  </label>
                  <Input
                    id="externalCourseId"
                    type="text"
                    value={externalIdText}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setExternalIdText(raw);
                      // Plain numbers update right away (so "Salvar" enables); URLs on blur.
                      const parsed = parseExternalCourseId(raw);
                      if (parsed === '' || /^\d+$/.test(raw.trim())) {
                        setFormData(prev => ({ ...prev, externalCourseId: parsed ? parseInt(parsed, 10) : null }));
                      }
                      if (errors.externalCourseId) setErrors(prev => ({ ...prev, externalCourseId: '' }));
                    }}
                    onBlur={() => {
                      const parsed = parseExternalCourseId(externalIdText);
                      setExternalIdText(parsed);
                      setFormData(prev => ({
                        ...prev,
                        externalCourseId: /^\d+$/.test(parsed) ? parseInt(parsed, 10) : null,
                      }));
                    }}
                    placeholder={tForm('externalCourseIdPlaceholder')}
                  />
                  <p className="text-xs text-muted-foreground mt-1">{tForm('externalCourseIdHelp')}</p>
                  {errors.externalCourseId && (
                    <p className="text-sm text-destructive mt-1">{errors.externalCourseId}</p>
                  )}
                </div>
              )}

              {/* Duration — students are removed when it ends (+7-day leeway) */}
              <FormField>
                <FormItem>
                  <FormLabel htmlFor="durationMonths">{tForm('durationLabel')}</FormLabel>
                  <CourseDurationSelect
                    value={formData.durationMonths ?? null}
                    onChange={(months) => setFormData(prev => ({ ...prev, durationMonths: months }))}
                    disabled={isLoading}
                  />
                  <p className="text-xs text-muted-foreground">{tForm('durationHelp')}</p>
                </FormItem>
              </FormField>

              {/* Majors (degree programs / graduações) this course belongs to */}
              <FormField>
                <FormItem>
                  <FormLabel>
                    {tForm('majorsLabel')}
                    <span className="ml-1 text-xs font-normal text-muted-foreground">({tForm('optional')})</span>
                  </FormLabel>
                  <MultiSelect
                    options={majors.map(m => ({ value: String(m.id), label: m.name }))}
                    selected={selectedMajorIds}
                    onChange={setSelectedMajorIds}
                    placeholder={tForm('majorsPlaceholder')}
                    searchPlaceholder={tForm('majorsSearch')}
                    emptyMessage={tForm('majorsEmpty')}
                    disabled={isLoading}
                  />
                  <p className="text-xs text-muted-foreground">{tForm('majorsHelp')}</p>
                </FormItem>
              </FormField>

              {errors.submit && (
                <p className="text-sm text-destructive">{errors.submit}</p>
              )}

              <div className="flex gap-3 pt-4">
                <Button type="submit" disabled={isLoading || !hasChanges()}>
                  {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {t('saveChanges')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.back()}
                  disabled={isLoading}
                >
                  {t('cancel')}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
        </div>
      </div>
    </AdminProfessorOnly>
  );
}