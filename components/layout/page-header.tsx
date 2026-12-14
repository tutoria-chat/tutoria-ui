'use client';

import React, { createContext, useContext } from 'react';
import { Breadcrumbs } from './breadcrumbs';
import type { BreadcrumbItem } from '@/lib/types';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * Set by a hub page (Integrações, Pessoas) that shows another page as one of its sections:
 * that page's header becomes a section header (h2, no breadcrumbs) under the hub's own h1.
 */
const EmbeddedPageContext = createContext(false);

export function EmbeddedPage({ children }: { children: React.ReactNode }) {
  return <EmbeddedPageContext.Provider value={true}>{children}</EmbeddedPageContext.Provider>;
}

export function useIsEmbeddedPage() {
  return useContext(EmbeddedPageContext);
}

export function PageHeader({ title, description, breadcrumbs = [], actions, children }: PageHeaderProps) {
  const embedded = useContext(EmbeddedPageContext);
  const Heading = embedded ? 'h2' : 'h1';

  return (
    <div className="space-y-4">
      {!embedded && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <Heading
            className={cn(
              'truncate font-bold tracking-tight',
              embedded ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl',
            )}
          >
            {title}
          </Heading>
          {description && <p className="text-sm text-muted-foreground sm:text-base">{description}</p>}
        </div>

        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>

      {children}
    </div>
  );
}
