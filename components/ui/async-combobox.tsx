'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Check, ChevronsUpDown, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

export interface AsyncComboboxOption<T = unknown> {
  value: string;
  label: string;
  /** Optional second line (e.g. a code), shown muted under the label. */
  description?: string;
  /** The raw entity, handed back on selection. */
  data?: T;
}

export interface AsyncComboboxPage<T = unknown> {
  items: AsyncComboboxOption<T>[];
  hasMore: boolean;
}

export interface AsyncComboboxProps<T = unknown> {
  value?: string;
  /** Label of the current value, shown on the trigger even if it isn't in the loaded page. */
  selectedLabel?: string;
  onValueChange: (value: string, option?: AsyncComboboxOption<T>) => void;
  /** Loads one page (1-based) of options for a search term — filtering happens on the server. */
  fetchPage: (search: string, page: number) => Promise<AsyncComboboxPage<T>>;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  loadingMessage?: string;
  loadMoreLabel?: string;
  errorMessage?: string;
  /** When set, a first item with this label clears the value (e.g. "All institutions"). */
  clearOptionLabel?: string;
  /** Picking the current option again keeps it (default: it clears the value). Always so with clearOptionLabel. */
  required?: boolean;
  /** Rendered before the label on the trigger. */
  icon?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  /** Associates a <label htmlFor> with the trigger. */
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  debounceMs?: number;
}

const LOAD_MORE_VALUE = '__async_combobox_load_more__';
const CLEAR_VALUE = '__async_combobox_clear__';
/** Distance (px) from the bottom of the list that triggers the next page. */
const SCROLL_THRESHOLD = 32;

/**
 * Searchable combobox whose options come from a paginated API: debounced
 * server-side search, first page on open, next page on scroll-to-bottom (or the
 * "load more" item), out-of-order responses ignored.
 */
export function AsyncCombobox<T = unknown>({
  value,
  selectedLabel,
  onValueChange,
  fetchPage,
  placeholder,
  searchPlaceholder,
  emptyMessage,
  loadingMessage,
  loadMoreLabel,
  errorMessage,
  clearOptionLabel,
  required = false,
  icon,
  disabled = false,
  className,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  debounceMs = 300,
}: AsyncComboboxProps<T>) {
  const t = useTranslations('common.asyncCombobox');
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [items, setItems] = React.useState<AsyncComboboxOption<T>[]>([]);
  const [hasMore, setHasMore] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(false);
  // The option picked here, so its label survives a new search/page.
  const [picked, setPicked] = React.useState<AsyncComboboxOption<T> | null>(null);

  // Latest request id: any response from an older request is dropped.
  const requestId = React.useRef(0);
  // Query + page of what's currently in `items` (the input may be ahead of it).
  const loaded = React.useRef({ query: '', page: 0 });
  const fetchRef = React.useRef(fetchPage);
  React.useEffect(() => {
    fetchRef.current = fetchPage;
  }, [fetchPage]);

  const load = React.useCallback((query: string, page: number) => {
    const current = ++requestId.current;
    setLoading(true);
    setError(false);
    fetchRef.current(query, page)
      .then((result) => {
        if (current !== requestId.current) return;
        setItems((prev) => {
          if (page === 1) return result.items;
          const seen = new Set(prev.map((o) => o.value));
          return [...prev, ...result.items.filter((o) => !seen.has(o.value))];
        });
        setHasMore(result.hasMore && result.items.length > 0);
        loaded.current = { query, page };
      })
      .catch(() => {
        if (current !== requestId.current) return;
        setError(true);
        setHasMore(false);
      })
      .finally(() => {
        if (current === requestId.current) setLoading(false);
      });
  }, []);

  // First page on open, then a debounced server search on every keystroke.
  React.useEffect(() => {
    if (!open) return;
    const query = search.trim();
    const handle = setTimeout(() => load(query, 1), query ? debounceMs : 0);
    return () => clearTimeout(handle);
  }, [open, search, debounceMs, load]);

  const loadMore = React.useCallback(() => {
    if (loading || !hasMore) return;
    load(loaded.current.query, loaded.current.page + 1);
  }, [loading, hasMore, load]);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      requestId.current++; // drop whatever is still in flight
      setSearch('');
      setLoading(false);
    }
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - SCROLL_THRESHOLD) loadMore();
  };

  const select = (option: AsyncComboboxOption<T>) => {
    if (option.value === value) {
      if (!required && !clearOptionLabel) onValueChange('', undefined);
    } else {
      setPicked(option);
      onValueChange(option.value, option);
    }
    handleOpenChange(false);
  };

  const triggerLabel = value
    ? selectedLabel ??
      (picked?.value === value ? picked.label : items.find((o) => o.value === value)?.label)
    : undefined;

  const showClear = !!clearOptionLabel && !search.trim();
  const initialLoading = loading && items.length === 0;

  return (
    // modal: inside a Dialog, the dialog's scroll lock would otherwise swallow the wheel over this list.
    <Popover modal open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledby}
          className={cn('w-full justify-between', className)}
          disabled={disabled}
        >
          <span className="flex min-w-0 items-center gap-2">
            {icon}
            <span className={cn('min-w-0 truncate', !triggerLabel && 'text-muted-foreground')} title={triggerLabel}>
              {triggerLabel ?? placeholder ?? t('placeholder')}
            </span>
          </span>
          <ChevronsUpDown aria-hidden="true" className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-48 max-w-(--radix-popover-content-available-width) p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={searchPlaceholder ?? t('search')}
            value={search}
            onValueChange={setSearch}
          />
          <CommandList onScroll={handleScroll} aria-busy={loading}>
            {showClear && (
              <CommandGroup>
                <CommandItem value={CLEAR_VALUE} onSelect={() => { onValueChange('', undefined); handleOpenChange(false); }}>
                  <Check aria-hidden="true" className={cn('mr-2 h-4 w-4', !value ? 'opacity-100' : 'opacity-0')} />
                  {clearOptionLabel}
                </CommandItem>
              </CommandGroup>
            )}

            {items.length > 0 && (
              <CommandGroup>
                {items.map((option) => (
                  <CommandItem key={option.value} value={option.value} onSelect={() => select(option)}>
                    <Check
                      aria-hidden="true"
                      className={cn('mr-2 h-4 w-4', value === option.value ? 'opacity-100' : 'opacity-0')}
                    />
                    <span className="min-w-0">
                      <span className="block truncate">{option.label}</span>
                      {option.description && (
                        <span className="block truncate text-xs text-muted-foreground">{option.description}</span>
                      )}
                    </span>
                  </CommandItem>
                ))}
                {hasMore && !loading && (
                  <CommandItem value={LOAD_MORE_VALUE} onSelect={loadMore} className="justify-center text-muted-foreground">
                    {loadMoreLabel ?? t('loadMore')}
                  </CommandItem>
                )}
              </CommandGroup>
            )}

            {loading && (
              <div role="status" className={cn('flex items-center justify-center gap-2 text-sm text-muted-foreground', initialLoading ? 'py-6' : 'py-2')}>
                <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                {loadingMessage ?? t('loading')}
              </div>
            )}

            {!loading && error && (
              <div role="alert" className="py-6 text-center text-sm text-destructive">
                {errorMessage ?? t('error')}
              </div>
            )}

            {!loading && !error && items.length === 0 && (
              <div role="status" className="py-6 text-center text-sm">
                {emptyMessage ?? t('empty')}
              </div>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
