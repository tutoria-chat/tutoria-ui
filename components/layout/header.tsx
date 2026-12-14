'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { LogOut, User, Settings, Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { UserSettingsModal } from '@/components/layout/user-settings-modal';
import { UniversitySwitcher } from '@/components/layout/university-switcher';
import { useAuth } from '@/components/auth/auth-provider';
import { getUserRoleDisplayName } from '@/lib/permissions';

interface HeaderProps {
  onMenuToggle?: () => void;
  isSidebarOpen?: boolean;
}

export function Header({ onMenuToggle, isSidebarOpen = false }: HeaderProps) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const t = useTranslations('header');
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const handleLogout = async () => {
    await logout(); // Logout will handle the redirect to /login
  };

  const handleSettingsClick = () => {
    setShowUserMenu(false);
    setShowSettingsModal(true);
  };

  // Close the user menu on Escape while it's open.
  useEffect(() => {
    if (!showUserMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowUserMenu(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showUserMenu]);

  if (!user) return null;

  return (
    <header className="sticky top-0 z-50 w-full bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex h-20 items-center px-4 sm:px-6 lg:px-8 max-w-[1920px] 2xl:max-w-[2200px] mx-auto w-full">
        <div className="max-w-[1600px] mx-auto w-full flex items-center">
        {/* Mobile menu button */}
        <Button
          variant="ghost"
          size="sm"
          onClick={onMenuToggle}
          aria-label={isSidebarOpen ? t('closeMenu') : t('openMenu')}
          aria-expanded={isSidebarOpen}
          className="mr-3 px-2 lg:hidden"
        >
          {isSidebarOpen ? (
            <X aria-hidden="true" className="h-5 w-5" />
          ) : (
            <Menu aria-hidden="true" className="h-5 w-5" />
          )}
        </Button>

        {/* University Switcher (shown when user belongs to multiple universities) */}
        <UniversitySwitcher />

        {/* Spacer to push content to the right */}
        <div className="flex-1"></div>

        {/* Right side actions */}
        <div className="flex items-center space-x-2">
          {/* TODO: Notifications - implement notification system */}
          {/* <Button variant="ghost" size="sm" className="hidden sm:flex">
            <Bell className="h-4 w-4" />
            <Badge
              variant="destructive"
              className="ml-1 h-5 w-5 rounded-full p-0 text-xs"
            >
              3
            </Badge>
          </Button>
          <Separator orientation="vertical" className="h-6 hidden sm:block" /> */}

          {/* User menu */}
          <div className="relative">
            <Button
              variant="ghost"
              className="flex items-center space-x-2 px-2"
              onClick={() => setShowUserMenu(!showUserMenu)}
              aria-haspopup="menu"
              aria-expanded={showUserMenu}
            >
              <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center">
                <User aria-hidden="true" className="h-4 w-4" />
              </div>
              <div className="hidden sm:block text-left">
                <div className="text-sm font-medium">
                  {user.firstName} {user.lastName}
                </div>
                <div className="text-xs text-muted-foreground">
                  {getUserRoleDisplayName(user.role)}
                </div>
              </div>
              <span className="sr-only">{`${user.firstName} ${user.lastName}`.trim()} — {t('userMenu')}</span>
            </Button>

            {/* User menu dropdown */}
            {showUserMenu && (
              <div role="menu" aria-label={t('userMenu')} className="absolute right-0 top-full mt-2 w-56 rounded-md border bg-popover p-1 shadow-md z-50">
                <div className="px-2 py-1.5 text-sm text-muted-foreground">
                  {user.email}
                </div>
                <Separator className="my-1" />

                <Button
                  variant="ghost"
                  size="sm"
                  role="menuitem"
                  className="w-full justify-start"
                  onClick={handleSettingsClick}
                >
                  <Settings aria-hidden="true" className="mr-2 h-4 w-4" />
                  {t('settings')}
                </Button>

                <Separator className="my-1" />

                <Button
                  variant="ghost"
                  size="sm"
                  role="menuitem"
                  className="w-full justify-start text-destructive hover:text-destructive"
                  onClick={handleLogout}
                >
                  <LogOut aria-hidden="true" className="mr-2 h-4 w-4" />
                  {t('logout')}
                </Button>
              </div>
            )}
          </div>
        </div>
        </div>
      </div>

      {/* Click overlay to close user menu */}
      {showUserMenu && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowUserMenu(false)}
        />
      )}

      {/* Settings Modal */}
      <UserSettingsModal
        open={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
      />
    </header>
  );
}