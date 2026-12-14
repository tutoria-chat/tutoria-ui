'use client';

import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  Filter
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { TableColumn } from '@/lib/types';

interface DataTableProps<T> {
  data: T[];
  columns: TableColumn<T>[];
  loading?: boolean;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    onPageChange: (page: number) => void;
    onLimitChange: (limit: number) => void;
  };
  sorting?: {
    column: string | null;
    direction: 'asc' | 'desc' | null;
    onSortChange: (column: string) => void;
  };
  search?: {
    value: string;
    placeholder?: string;
    onSearchChange: (value: string) => void;
  };
  actions?: React.ReactNode;
  emptyMessage?: string;
  className?: string;
  onRowClick?: (item: T, index: number) => void;
  rowClassName?: (item: T, index: number) => string | undefined;
}

export function DataTable<T>({
  data,
  columns,
  loading = false,
  pagination,
  sorting,
  search,
  actions,
  emptyMessage = 'No data available',
  className,
  onRowClick,
  rowClassName,
}: DataTableProps<T>) {
  const t = useTranslations('common');
  const [hoveredRow, setHoveredRow] = useState<number | null>(null);

  const renderCell = (item: T, column: TableColumn<T>, index: number) => {
    if (column.render) {
      return column.render(item[column.key as keyof T], item);
    }
    
    const value = item[column.key as keyof T];
    
    if (value === null || value === undefined) {
      return <span className="text-muted-foreground">—</span>;
    }
    
    return String(value);
  };

  const renderSortIcon = (columnKey: string) => {
    if (!sorting || sorting.column !== columnKey) {
      return <ArrowUpDown aria-hidden="true" className="ml-1 h-3 w-3 opacity-50" />;
    }

    return sorting.direction === 'asc' ? (
      <ArrowUp aria-hidden="true" className="ml-1 h-3 w-3" />
    ) : (
      <ArrowDown aria-hidden="true" className="ml-1 h-3 w-3" />
    );
  };

  const getPaginationRange = () => {
    if (!pagination) return [];
    
    const { page, total, limit } = pagination;
    const totalPages = Math.ceil(total / limit);
    const delta = 2;
    const range = [];
    const rangeWithDots = [];

    for (
      let i = Math.max(2, page - delta);
      i <= Math.min(totalPages - 1, page + delta);
      i++
    ) {
      range.push(i);
    }

    if (page - delta > 2) {
      rangeWithDots.push(1, '...');
    } else {
      rangeWithDots.push(1);
    }

    rangeWithDots.push(...range);

    if (page + delta < totalPages - 1) {
      rangeWithDots.push('...', totalPages);
    } else if (totalPages > 1) {
      rangeWithDots.push(totalPages);
    }

    return rangeWithDots;
  };

  return (
    <div className={cn("space-y-4", className)}>
      {/* Header with search and actions */}
      {(search || actions) && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {search && (
            <div className="relative w-full sm:max-w-sm lg:max-w-md">
              <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                placeholder={search.placeholder || t('searchLabel')}
                aria-label={search.placeholder || t('searchLabel')}
                value={search.value}
                onChange={(e) => search.onSearchChange(e.target.value)}
                className="pl-9 h-10 text-sm sm:text-base"
              />
            </div>
          )}

          {actions && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {actions}
            </div>
          )}
        </div>
      )}

      {/* Table */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((column) => {
                const key = String(column.key);
                const isSorted = sorting?.column === key;
                const ariaSort = column.sortable
                  ? isSorted
                    ? sorting?.direction === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                  : undefined;
                return (
                  <TableHead
                    key={key}
                    aria-sort={ariaSort}
                    className={cn(column.width && `w-[${column.width}]`)}
                  >
                    {column.sortable && sorting ? (
                      <button
                        type="button"
                        onClick={() => sorting.onSortChange(key)}
                        className="flex items-center select-none rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {column.label}
                        {renderSortIcon(key)}
                      </button>
                    ) : (
                      <div className="flex items-center">{column.label}</div>
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center"
                >
                  <div role="status" className="flex items-center justify-center">
                    <div aria-hidden="true" className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
                    <span className="ml-2 text-muted-foreground">{t('loading')}</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell 
                  colSpan={columns.length} 
                  className="h-24 text-center text-muted-foreground"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            ) : (
              data.map((item, index) => (
                <TableRow
                  key={index}
                  className={cn(
                    onRowClick && "cursor-pointer",
                    hoveredRow === index && "bg-muted/50",
                    rowClassName?.(item, index)
                  )}
                  // No role="button" on the row: it would hide the table semantics from screen
                  // readers and nest the row's own buttons inside another button.
                  tabIndex={onRowClick ? 0 : undefined}
                  onMouseEnter={() => setHoveredRow(index)}
                  onMouseLeave={() => setHoveredRow(null)}
                  onKeyDown={(e) => {
                    if (!onRowClick) return;
                    // Enter/Space activate the row, unless focus is on a control inside it.
                    const target = e.target as HTMLElement;
                    if (target.closest('button') || target.closest('a')) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onRowClick(item, index);
                    }
                  }}
                  onClick={(e) => {
                    // Only trigger row click if not clicking on action buttons
                    const target = e.target as HTMLElement;
                    if (!target.closest('button') && !target.closest('a') && onRowClick) {
                      onRowClick(item, index);
                    }
                  }}
                >
                  {columns.map((column) => (
                    <TableCell key={String(column.key)}>
                      {renderCell(item, column, index)}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {pagination && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Rows per page */}
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="whitespace-nowrap">{t('pagination.rowsPerPage')}</span>
            <Select
              value={String(pagination.limit)}
              onValueChange={(value) => pagination.onLimitChange(Number(value))}
            >
              <SelectTrigger className="w-[70px]" aria-label={t('pagination.rowsPerPage')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="10">10</SelectItem>
                <SelectItem value="20">20</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Page info + navigation */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground whitespace-nowrap">
              {t('pagination.showing', {
                from: (pagination.page - 1) * pagination.limit + 1,
                to: Math.min(pagination.page * pagination.limit, pagination.total),
                total: pagination.total
              })}
            </span>

            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                aria-label={t('pagination.firstPage')}
                onClick={() => pagination.onPageChange(1)}
                disabled={pagination.page === 1}
              >
                <ChevronsLeft aria-hidden="true" className="h-4 w-4" />
              </Button>

              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                aria-label={t('pagination.previousPage')}
                onClick={() => pagination.onPageChange(pagination.page - 1)}
                disabled={pagination.page === 1}
              >
                <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              </Button>

              {/* Page numbers: hide individual numbers on very small screens, show on sm+ */}
              <div className="hidden sm:flex items-center gap-1">
                {getPaginationRange().map((pageNum, index) => (
                  <React.Fragment key={index}>
                    {pageNum === '...' ? (
                      <span className="px-1.5 text-sm text-muted-foreground" aria-hidden="true">…</span>
                    ) : (
                      <Button
                        variant={pageNum === pagination.page ? "default" : "outline"}
                        size="icon"
                        className="h-8 w-8 text-sm"
                        aria-label={t('pagination.goToPage', { page: pageNum })}
                        aria-current={pageNum === pagination.page ? 'page' : undefined}
                        onClick={() => pagination.onPageChange(Number(pageNum))}
                      >
                        {pageNum}
                      </Button>
                    )}
                  </React.Fragment>
                ))}
              </div>

              {/* On mobile, just show current page / total */}
              <span className="sm:hidden text-sm text-muted-foreground px-1.5 whitespace-nowrap">
                {pagination.page} / {Math.ceil(pagination.total / pagination.limit)}
              </span>

              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                aria-label={t('pagination.nextPage')}
                onClick={() => pagination.onPageChange(pagination.page + 1)}
                disabled={pagination.page >= Math.ceil(pagination.total / pagination.limit)}
              >
                <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </Button>

              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                aria-label={t('pagination.lastPage')}
                onClick={() => pagination.onPageChange(Math.ceil(pagination.total / pagination.limit))}
                disabled={pagination.page >= Math.ceil(pagination.total / pagination.limit)}
              >
                <ChevronsRight aria-hidden="true" className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}