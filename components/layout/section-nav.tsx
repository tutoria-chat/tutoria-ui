'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';

export interface SectionNavItem {
  key: string;
  /** Query value written in the link when it differs from the key. */
  value?: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: number | string;
  /** Shown with a lock: the feature exists but is not in this institution's plan. */
  locked?: boolean;
}

/**
 * Sub-navigation for hub pages and the course workspace. Each entry is a link
 * (`?<param>=<key>`), so sections can be bookmarked, reloaded and opened in a new tab.
 */
export function SectionNav({
  items,
  active,
  param = 'section',
  label,
  keep = [],
  variant = 'underline',
  onSelect,
}: {
  items: SectionNavItem[];
  active: string;
  param?: string;
  label: string;
  /** Other query params to carry over when switching. */
  keep?: string[];
  variant?: 'underline' | 'pills';
  /** When set, sections switch in place (no navigation); hrefs are still real for new tabs. */
  onSelect?: (key: string) => void;
}) {
  const pathname = usePathname();
  const search = useSearchParams();

  const hrefFor = (item: SectionNavItem) => {
    const key = item.value ?? item.key;
    const params = new URLSearchParams();
    for (const k of keep) {
      const v = search.get(k);
      if (v) params.set(k, v);
    }
    params.set(param, key);
    return `${pathname}?${params.toString()}`;
  };

  return (
    <nav aria-label={label} className={cn(variant === 'underline' ? 'border-b border-border' : '')}>
      <ul className={cn('flex gap-1 overflow-x-auto', variant === 'underline' ? '-mb-px' : 'flex-wrap')}>
        {items.map((item) => {
          const isActive = item.key === active;
          const Icon = item.icon;
          return (
            <li key={item.key} className="shrink-0">
              <Link
                href={hrefFor(item)}
                scroll={false}
                aria-current={isActive ? 'page' : undefined}
                onClick={(e) => {
                  if (onSelect && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
                    e.preventDefault();
                    onSelect(item.key);
                  }
                }}
                className={cn(
                  'inline-flex items-center gap-2 whitespace-nowrap text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                  variant === 'underline'
                    ? cn(
                        'border-b-2 px-3 py-2.5',
                        isActive ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
                      )
                    : cn(
                        'rounded-full px-3.5 py-1.5',
                        isActive ? 'bg-primary text-primary-foreground' : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
                      ),
                )}
              >
                {Icon && <Icon className="h-4 w-4" />}
                {item.label}
                {item.locked && (
                  <svg aria-hidden viewBox="0 0 24 24" className="h-3.5 w-3.5 opacity-70" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="5" y="11" width="14" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                  </svg>
                )}
                {item.badge !== undefined && item.badge !== 0 && item.badge !== '' && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-xs leading-none',
                      isActive && variant === 'pills' ? 'bg-primary-foreground/20' : 'bg-muted text-foreground/80',
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
