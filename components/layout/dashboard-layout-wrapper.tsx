'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Header } from '@/components/layout/header';
import { Sidebar } from '@/components/layout/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { ImpersonationBanner } from '@/components/auth/impersonate-dialog';
import { UsageBanner } from '@/components/layout/usage-banner';
import { RouteAccessGuard } from '@/components/auth/route-access-guard';

export function DashboardLayoutWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const t = useTranslations('common');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [hasMounted, setHasMounted] = useState(false);

  // Read localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem('tutoria_sidebar_collapsed');
    if (stored === 'true') {
      setIsCollapsed(true);
    }
    setHasMounted(true);
  }, []);

  const toggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen);
  };

  const closeSidebar = () => {
    setIsSidebarOpen(false);
  };

  const toggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('tutoria_sidebar_collapsed', String(next));
      return next;
    });
  };

  return (
    <TooltipProvider delayDuration={200}>
      {/* Keyboard users can jump straight past the sidebar/header to the page. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
      >
        {t('skipToContent')}
      </a>
      <div className="flex h-screen bg-background">
        {/* Sidebar */}
        <Sidebar
          isOpen={isSidebarOpen}
          onClose={closeSidebar}
          isCollapsed={isCollapsed}
          onToggleCollapse={toggleCollapse}
        />

        {/* Main content */}
        {/* On mobile (< lg): no margin, sidebar is overlay */}
        {/* On desktop (lg+): margin-left matches sidebar width + offset */}
        <div
          className={cn(
            "flex flex-1 flex-col overflow-hidden",
            "lg:transition-[margin-left] lg:duration-300 lg:ease-in-out",
            // Desktop margins — sidebar is fixed/floating so content needs offset
            hasMounted
              ? (isCollapsed ? "lg:ml-[6.25rem]" : "lg:ml-[17.75rem]")
              : "lg:ml-[17.75rem]"
          )}
        >
          <ImpersonationBanner />
          <UsageBanner />

          {/* Header */}
          <Header
            onMenuToggle={toggleSidebar}
            isSidebarOpen={isSidebarOpen}
          />

          {/* Page content */}
          <main id="main-content" tabIndex={-1} className="flex-1 overflow-y-auto focus:outline-none">
            <div className="mx-auto w-full max-w-[3200px] px-4 py-5 sm:px-6 lg:px-8">
              <RouteAccessGuard>{children}</RouteAccessGuard>
            </div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
