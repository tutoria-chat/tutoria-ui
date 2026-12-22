'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AsyncCombobox, type AsyncComboboxProps } from '@/components/ui/async-combobox';
import { apiClient } from '@/lib/api';
import type { University } from '@/lib/types';

export const UNIVERSITY_PICKER_PAGE_SIZE = 20;

/** One page of institutions for an AsyncCombobox, searched on the server. */
export async function fetchUniversityOptions(search: string, page: number) {
  const response = await apiClient.getUniversities({
    search: search || undefined,
    page,
    size: UNIVERSITY_PICKER_PAGE_SIZE,
  });
  const items = response.items ?? [];
  return {
    items: items.map((u) => ({
      value: String(u.id),
      label: u.name,
      description: u.code && u.code !== u.name ? u.code : undefined,
      data: u,
    })),
    hasMore: page * UNIVERSITY_PICKER_PAGE_SIZE < (response.total ?? 0),
  };
}

type UniversityComboboxProps = Omit<
  AsyncComboboxProps<University>,
  'fetchPage' | 'searchPlaceholder' | 'emptyMessage'
> & {
  searchPlaceholder?: string;
  emptyMessage?: string;
  /** Institution codes left out of the list. */
  excludeCodes?: readonly string[];
};

/** Institution picker backed by the paginated GET /api/universities (server-side search). */
export function UniversityCombobox({ searchPlaceholder, emptyMessage, excludeCodes, ...props }: UniversityComboboxProps) {
  const t = useTranslations('common.institutionPicker');
  const fetchPage = async (search: string, page: number) => {
    const result = await fetchUniversityOptions(search, page);
    if (!excludeCodes) return result;
    return { ...result, items: result.items.filter((o) => !excludeCodes.includes(o.data.code)) };
  };
  return (
    <AsyncCombobox<University>
      {...props}
      fetchPage={fetchPage}
      placeholder={props.placeholder ?? t('placeholder')}
      searchPlaceholder={searchPlaceholder ?? t('search')}
      emptyMessage={emptyMessage ?? t('empty')}
    />
  );
}
