'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AsyncCombobox, type AsyncComboboxProps } from '@/components/ui/async-combobox';
import { apiClient } from '@/lib/api';
import type { Course } from '@/lib/types';

const COURSE_PICKER_PAGE_SIZE = 20;

type CourseComboboxProps = Omit<AsyncComboboxProps<Course>, 'fetchPage'> & {
  /** Only courses of this institution; omit for every course the user may see. */
  universityId?: number | null;
};

/**
 * Course picker backed by the paginated GET /api/courses (server-side search). The API returns at most 100
 * courses per page, so a list loaded once and filtered in the browser would miss the rest.
 */
export function CourseCombobox({ universityId, ...props }: CourseComboboxProps) {
  const t = useTranslations('common.coursePicker');
  const fetchPage = React.useCallback(async (search: string, page: number) => {
    const response = await apiClient.getCourses({
      search: search || undefined,
      page,
      size: COURSE_PICKER_PAGE_SIZE,
      ...(universityId ? { universityId } : {}),
    });
    return {
      items: (response.items ?? []).map((c) => ({
        value: String(c.id),
        label: c.name,
        description: c.code && c.code !== c.name ? c.code : undefined,
        data: c,
      })),
      hasMore: page * COURSE_PICKER_PAGE_SIZE < (response.total ?? 0),
    };
  }, [universityId]);

  return (
    <AsyncCombobox<Course>
      // Another institution = another list: never show the previous one while loading.
      key={universityId ?? 'all'}
      {...props}
      fetchPage={fetchPage}
      placeholder={props.placeholder ?? t('placeholder')}
      searchPlaceholder={props.searchPlaceholder ?? t('search')}
      emptyMessage={props.emptyMessage ?? t('empty')}
    />
  );
}
