'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Combobox } from '@/components/ui/combobox';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { MultiSelect } from '@/components/ui/multi-select';
import { Switch } from '@/components/ui/switch';
import { CourseDurationSelect } from '@/components/courses/course-duration-select';
import { UniversityCombobox } from '@/components/universities/university-combobox';
import { useAuth } from '@/components/auth/auth-provider';
import { apiClient, ApiError } from '@/lib/api';
import { toast } from 'sonner';
import type { Course, CourseCreate, CourseUpdate, Major, Professor, University } from '@/lib/types';

/** Extract an integer course ID from a plain number string or a URL that contains it. */
export function parseExternalCourseId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Plain integer?
  if (/^\d+$/.test(trimmed)) return trimmed;
  // Try common URL query params: courseId, course_id, id
  const urlMatch = trimmed.match(/[?&](?:courseId|course_id|id)=(\d+)/i);
  if (urlMatch) return urlMatch[1];
  // Last numeric segment in path (e.g., /course/view.php?id=1234)
  const lastNumber = trimmed.match(/(\d+)(?:\D*)$/);
  if (lastNumber) return lastNumber[1];
  return trimmed;
}

interface CourseFormProps {
  course?: Course;
  onSubmit: (data: CourseCreate | CourseUpdate) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  initialUniversityId?: number;
  onProfessorsChange?: (ids: number[]) => void;
  universityHasAssignments?: boolean;
}

export function CourseForm({ course, onSubmit, onCancel, isLoading = false, initialUniversityId, onProfessorsChange, universityHasAssignments = false }: CourseFormProps) {
  const { user } = useAuth();
  const t = useTranslations('courses.form');
  const [formData, setFormData] = useState({
    name: course?.name || '',
    code: course?.code || '',
    description: course?.description || '',
    universityId: course?.universityId || initialUniversityId || user?.universityId || '',
    externalCourseId: course?.externalCourseId?.toString() ?? '',
  });
  const [titleTracks, setTitleTracks] = useState<string[]>(
    course?.titleTracks ? course.titleTracks.split(',').map(s => s.trim()).filter(Boolean) : []
  );
  const [enableEnem, setEnableEnem] = useState<boolean>(course?.enableEnem ?? false);
  const [enemArea, setEnemArea] = useState<string>(course?.enemArea ?? '');
  const [durationMonths, setDurationMonths] = useState<number | null>(course?.durationMonths ?? null);
  // The picked institution (super_admin): its name for the trigger and its hasAssignments flag.
  const [selectedUniversity, setSelectedUniversity] = useState<University | null>(null);
  const [professors, setProfessors] = useState<Professor[]>([]);
  const [selectedProfessorIds, setSelectedProfessorIds] = useState<string[]>([]);
  const [loadingProfessors, setLoadingProfessors] = useState(false);
  const [majors, setMajors] = useState<Major[]>([]);
  const [selectedMajorIds, setSelectedMajorIds] = useState<string[]>(
    course?.majors?.map(m => String(m.id)) ?? []
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadingUniversities, setLoadingUniversities] = useState(false);

  const isCreateMode = !course;

  const pickedUniversity =
    selectedUniversity && selectedUniversity.id === Number(formData.universityId) ? selectedUniversity : null;

  // Derive effective hasAssignments: prop OR selected university's flag (super_admin picker)
  const effectiveHasAssignments = universityHasAssignments || (pickedUniversity?.hasAssignments ?? false);

  // Super admin: load only the preset/current institution (name + flags); the
  // picker itself searches the API page by page.
  const presetUniversityId = initialUniversityId || course?.universityId;
  useEffect(() => {
    if (user?.role !== 'super_admin' || !presetUniversityId) return;
    let cancelled = false;
    setLoadingUniversities(true);
    apiClient.getUniversity(presetUniversityId)
      .then((university) => { if (!cancelled) setSelectedUniversity(university); })
      .catch((error) => console.error('Failed to load university:', error))
      .finally(() => { if (!cancelled) setLoadingUniversities(false); });
    return () => { cancelled = true; };
  }, [user?.role, presetUniversityId]);

  // Load professors when university changes (create mode only)
  useEffect(() => {
    if (!isCreateMode || !formData.universityId) {
      setProfessors([]);
      setSelectedProfessorIds([]);
      return;
    }

    const load = async () => {
      setLoadingProfessors(true);
      try {
        const response = await apiClient.getProfessors({ universityId: Number(formData.universityId), size: 200 });
        setProfessors(response.items);
      } catch {
        // Non-critical: professor selection is optional
      } finally {
        setLoadingProfessors(false);
      }
    };

    load();
  }, [formData.universityId, isCreateMode]);

  // Load the university's Majors (degree programs) so they can be picked here.
  useEffect(() => {
    if (!formData.universityId) {
      setMajors([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const list = await apiClient.getUniversityMajors(Number(formData.universityId));
        if (!cancelled) setMajors(list);
      } catch {
        // Non-critical: majors are optional
      }
    })();
    return () => { cancelled = true; };
  }, [formData.universityId]);

  const handleProfessorsChange = (ids: string[]) => {
    setSelectedProfessorIds(ids);
    onProfessorsChange?.(ids.map(Number));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const newErrors: Record<string, string> = {};
    if (!formData.name.trim()) newErrors.name = t('nameRequired');
    if (!formData.code.trim()) newErrors.code = t('codeRequired');
    if (!formData.universityId) newErrors.universityId = t('universityRequired');
    if (enableEnem && !enemArea) newErrors.enemArea = t('enemAreaRequired');
    if (isCreateMode && !durationMonths) newErrors.durationMonths = t('durationRequired');
    const parsedExternalId = parseExternalCourseId(formData.externalCourseId);
    if (parsedExternalId && !/^\d+$/.test(parsedExternalId)) newErrors.externalCourseId = t('externalCourseIdInvalid');

    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      toast.error(t('validationError'), { description: t('validationErrorDesc') });
      const firstErrorField = Object.keys(newErrors)[0];
      const errorElement = document.getElementById(firstErrorField);
      if (errorElement) {
        errorElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        errorElement.focus();
      }
      return;
    }

    try {
      await onSubmit({
        name: formData.name.trim(),
        code: formData.code.trim(),
        description: formData.description.trim() || undefined,
        universityId: Number(formData.universityId),
        externalCourseId: /^\d+$/.test(parseExternalCourseId(formData.externalCourseId))
          ? parseInt(parseExternalCourseId(formData.externalCourseId), 10)
          : null,
        titleTracks: titleTracks.length > 0 ? titleTracks.join(',') : '',
        enableEnem,
        enemArea: enableEnem ? (enemArea || null) : null,
        majorIds: selectedMajorIds.map(Number),
        durationMonths,
      });
    } catch (error) {
      console.error('Form submission error:', error);
      if (error instanceof ApiError && error.isPlanLimitError) {
        toast.error(error.message, {
          action: { label: t('upgradePlan'), onClick: () => window.location.href = '/subscription' },
        });
        setErrors({ submit: error.message });
      } else {
        setErrors({ submit: error instanceof Error ? error.message : t('saveError') });
      }
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: '' }));
  };

  // Keep exactly what the user types (parsing on every keystroke broke typing a
  // URL); parse when they leave the field and again on submit.
  const handleExternalCourseIdChange = (raw: string) => {
    setFormData(prev => ({ ...prev, externalCourseId: raw }));
    if (errors.externalCourseId) setErrors(prev => ({ ...prev, externalCourseId: '' }));
  };

  const handleExternalCourseIdBlur = () => {
    setFormData(prev => ({ ...prev, externalCourseId: parseExternalCourseId(prev.externalCourseId) }));
  };

  return (
    <Card className="w-full max-w-6xl">
      <CardHeader>
        <CardTitle>{course ? t('edit') : t('create')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-x-6 gap-y-4 lg:grid-cols-2 lg:[&>*:has(textarea)]:col-span-2 lg:[&>*:last-child]:col-span-2 lg:[&>p]:col-span-2">
          {/* Course Name */}
          <FormField>
            <FormItem>
              <FormLabel htmlFor="name">{t('nameLabel')}</FormLabel>
              <Input
                id="name"
                type="text"
                placeholder={t('namePlaceholder')}
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                disabled={isLoading}
                required
                className={errors.name ? 'border-destructive' : ''}
              />
              {errors.name && <FormMessage>{errors.name}</FormMessage>}
            </FormItem>
          </FormField>

          {/* Course Code */}
          <FormField>
            <FormItem>
              <FormLabel htmlFor="code">{t('codeLabel')}</FormLabel>
              <Input
                id="code"
                type="text"
                placeholder={t('codePlaceholder')}
                value={formData.code}
                onChange={(e) => handleInputChange('code', e.target.value)}
                disabled={isLoading}
                required
                className={errors.code ? 'border-destructive' : ''}
              />
              {errors.code && <FormMessage>{errors.code}</FormMessage>}
            </FormItem>
          </FormField>

          {/* University Selection */}
          <FormField>
            <FormItem>
              <FormLabel htmlFor="universityId">{t('universityLabel')}</FormLabel>
              {user?.role === 'super_admin' ? (
                <UniversityCombobox
                  id="universityId"
                  value={String(formData.universityId)}
                  selectedLabel={pickedUniversity?.name ?? (course && course.universityId === Number(formData.universityId) ? course.universityName : undefined)}
                  onValueChange={(value, option) => {
                    setSelectedUniversity(option?.data ?? null);
                    handleInputChange('universityId', value);
                  }}
                  placeholder={loadingUniversities ? t('loadingUniversities') : t('universityPlaceholder')}
                  disabled={isLoading || !!initialUniversityId}
                />
              ) : (
                <Input
                  value={user?.universityId ? t('universityIdLabel', { id: user.universityId }) : t('noUniversity')}
                  disabled
                  className="bg-muted"
                />
              )}
              {errors.universityId && <FormMessage>{errors.universityId}</FormMessage>}
            </FormItem>
          </FormField>

          {/* Description */}
          <FormField>
            <FormItem>
              <FormLabel htmlFor="description">{t('descriptionLabel')}</FormLabel>
              <Textarea
                id="description"
                placeholder={t('descriptionPlaceholder')}
                value={formData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                disabled={isLoading}
                rows={4}
              />
              {errors.description && <FormMessage>{errors.description}</FormMessage>}
            </FormItem>
          </FormField>

          {/* Duration — students are removed when it ends (+7-day leeway) */}
          <FormField>
            <FormItem>
              <FormLabel htmlFor="durationMonths">
                {t('durationLabel')}{isCreateMode && <span className="text-destructive"> *</span>}
              </FormLabel>
              <CourseDurationSelect
                value={durationMonths}
                onChange={(months) => {
                  setDurationMonths(months);
                  if (errors.durationMonths) setErrors(prev => ({ ...prev, durationMonths: '' }));
                }}
                disabled={isLoading}
                invalid={!!errors.durationMonths}
              />
              <p className="text-xs text-muted-foreground">{t('durationHelp')}</p>
              {errors.durationMonths && <FormMessage>{errors.durationMonths}</FormMessage>}
            </FormItem>
          </FormField>

          {/* Platform Course ID — only shown when university has HasAssignments=true */}
          {effectiveHasAssignments && (
            <FormField>
              <FormItem>
                <FormLabel htmlFor="externalCourseId">
                  {t('externalCourseIdLabel')}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">({t('optional')})</span>
                </FormLabel>
                <Input
                  id="externalCourseId"
                  type="text"
                  placeholder={t('externalCourseIdPlaceholder')}
                  value={formData.externalCourseId}
                  onChange={(e) => handleExternalCourseIdChange(e.target.value)}
                  onBlur={handleExternalCourseIdBlur}
                  disabled={isLoading}
                  className={errors.externalCourseId ? 'border-destructive' : ''}
                />
                <p className="text-xs text-muted-foreground">{t('externalCourseIdHelp')}</p>
                {errors.externalCourseId && <FormMessage>{errors.externalCourseId}</FormMessage>}
              </FormItem>
            </FormField>
          )}

          {/* Discipline tracks this course counts toward for student titles */}
          <FormField>
            <FormItem>
              <FormLabel htmlFor="titleTracks">
                {t('titleTracksLabel')}
                <span className="ml-1 text-xs font-normal text-muted-foreground">({t('optional')})</span>
              </FormLabel>
              <MultiSelect
                options={[
                  { value: 'math', label: t('tracks.math') },
                  { value: 'programming', label: t('tracks.programming') },
                  { value: 'science', label: t('tracks.science') },
                  { value: 'health', label: t('tracks.health') },
                  { value: 'business', label: t('tracks.business') },
                  { value: 'language', label: t('tracks.language') },
                  { value: 'humanities', label: t('tracks.humanities') },
                ]}
                selected={titleTracks}
                onChange={setTitleTracks}
                placeholder={t('titleTracksPlaceholder')}
              />
              <p className="text-xs text-muted-foreground">{t('titleTracksHelp')}</p>
            </FormItem>
          </FormField>

          {/* Majors (degree programs / graduações) this course belongs to */}
          <FormField>
            <FormItem>
              <FormLabel>
                {t('majorsLabel')}
                <span className="ml-1 text-xs font-normal text-muted-foreground">({t('optional')})</span>
              </FormLabel>
              <MultiSelect
                options={majors.map(m => ({ value: String(m.id), label: m.name }))}
                selected={selectedMajorIds}
                onChange={setSelectedMajorIds}
                placeholder={t('majorsPlaceholder')}
                searchPlaceholder={t('majorsSearch')}
                emptyMessage={t('majorsEmpty')}
                disabled={isLoading || !formData.universityId}
              />
              <p className="text-xs text-muted-foreground">{t('majorsHelp')}</p>
            </FormItem>
          </FormField>

          {/* ENEM/Vestibular toggle — off by default; only pre-vestibular courses enable it */}
          <FormField>
            <FormItem>
              <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
                <div className="space-y-0.5">
                  <FormLabel htmlFor="enableEnem">{t('enableEnemLabel')}</FormLabel>
                  <p className="text-xs text-muted-foreground">{t('enableEnemHelp')}</p>
                </div>
                <Switch
                  id="enableEnem"
                  checked={enableEnem}
                  onCheckedChange={setEnableEnem}
                  disabled={isLoading}
                />
              </div>
              {enableEnem && (
                <div className="mt-3">
                  <FormLabel htmlFor="enemArea">{t('enemAreaLabel')}</FormLabel>
                  <Combobox
                    options={[
                      { value: 'matematica', label: t('enemAreas.matematica') },
                      { value: 'linguagens', label: t('enemAreas.linguagens') },
                      { value: 'natureza', label: t('enemAreas.natureza') },
                      { value: 'humanas', label: t('enemAreas.humanas') },
                    ]}
                    value={enemArea}
                    onValueChange={setEnemArea}
                    placeholder={t('enemAreaPlaceholder')}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">{t('enemAreaHelp')}</p>
                  {errors.enemArea && <FormMessage>{errors.enemArea}</FormMessage>}
                </div>
              )}
            </FormItem>
          </FormField>

          {/* Optional Professor Selection — create mode only, shown when university is set */}
          {/* Professors creating their own discipline are assigned by the API; picking others needs staff access. */}
          {isCreateMode && formData.universityId && (user?.role === 'super_admin' || user?.permissions?.includes('staff:read')) && (
            <FormField>
              <FormItem>
                <FormLabel htmlFor="professors">
                  {t('professorsOptionalLabel')}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">({t('optional')})</span>
                </FormLabel>
                {loadingProfessors ? (
                  <p className="text-sm text-muted-foreground">{t('loadingProfessors')}</p>
                ) : professors.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('noProfessorsAvailable')}</p>
                ) : (
                  <MultiSelect
                    options={professors.map(p => ({
                      value: String(p.id),
                      label: `${p.firstName} ${p.lastName}`.trim() || p.email,
                    }))}
                    selected={selectedProfessorIds}
                    onChange={handleProfessorsChange}
                    placeholder={t('selectProfessors')}
                    searchPlaceholder={t('searchProfessors')}
                    emptyMessage={t('noProfessorsFound')}
                  />
                )}
                <p className="text-xs text-muted-foreground">{t('professorsHint')}</p>
              </FormItem>
            </FormField>
          )}

          {/* Submit Error */}
          {errors.submit && <FormMessage>{errors.submit}</FormMessage>}

          {/* Actions */}
          <div className="flex items-center justify-end space-x-2 pt-4">
            <Button type="button" variant="outline" onClick={onCancel} disabled={isLoading}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? (course ? t('updating') : t('creating')) : (course ? t('update') : t('create'))}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
