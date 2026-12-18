'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Plus, Edit, Trash2, Eye, Building2, Palette, Link2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { DataTable } from '@/components/shared/data-table';
import { Button } from '@/components/ui/button';
import { SuperAdminOnly } from '@/components/auth/role-guard';
import { useAuth } from '@/components/auth/auth-provider';
import { useFetch } from '@/lib/hooks';
import { formatDateShort } from '@/lib/utils';
import type { University, TableColumn, BreadcrumbItem, PaginatedResponse } from '@/lib/types';
import { toast } from 'sonner';
import { useConfirmDialog } from '@/components/ui/confirm-dialog';
import { UniversityAppearanceModal } from '@/components/universities/UniversityAppearanceModal';
import { TrustedOriginsModal } from '@/components/universities/TrustedOriginsModal';
import { PricingModeBadge } from '@/components/pricing/pricing-mode-badge';

export default function UniversitiesPage() {
  const { user } = useAuth();
  const router = useRouter();
  const t = useTranslations('universities');
  const tCommon = useTranslations('common');

  // For professors, redirect to dashboard instead of showing universities list
  React.useEffect(() => {
    if (user && user.role !== 'super_admin') {
      router.push('/dashboard');
    }
  }, [user, router]);

  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [appearanceModalOpen, setAppearanceModalOpen] = useState(false);
  const [selectedUniversityForAppearance, setSelectedUniversityForAppearance] = useState<University | null>(null);
  const [originsModalOpen, setOriginsModalOpen] = useState(false);
  const [selectedUniversityForOrigins, setSelectedUniversityForOrigins] = useState<University | null>(null);
  const [sortColumn, setSortColumn] = useState<string | null>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc' | null>('asc');

  // API call to get universities (only for super_admin)
  const apiUrl = `/api/universities/?page=${page}&size=${limit}${searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : ''}`;
  const { data: universitiesResponse, loading, error, refetch } = useFetch<PaginatedResponse<University>>(apiUrl);

  // Confirm dialog
  const { confirm, dialog } = useConfirmDialog();

  const breadcrumbs: BreadcrumbItem[] = [
    { label: t('title'), isCurrentPage: true }
  ];

  const columns: TableColumn<University>[] = [
    {
      key: 'name',
      label: t('columns.universityName'),
      sortable: true,
      render: (value, university) => (
        <div className="flex items-center space-x-2">
          <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
            <Building2 className="h-4 w-4 text-primary" />
          </div>
          <div>
            <div className="font-medium">{university.name}</div>
            {university.description && (
              <div className="text-sm text-muted-foreground truncate max-w-xs">
                {university.description}
              </div>
            )}
          </div>
        </div>
      )
    },
    {
      key: 'pricingMode',
      label: t('columns.pricingMode'),
      render: (_, university) => <PricingModeBadge mode={university.pricingMode} hasContract={university.hasContract} />,
    },
    {
      key: 'createdAt',
      label: t('columns.createdAt'),
      sortable: true,
      render: (value) => formatDateShort(value as string)
    },
    {
      key: 'actions',
      label: t('columns.actions'),
      width: '120px',
      render: (_, university) => (
        <div className="flex items-center space-x-1">
          <Button
            variant="ghost"
            size="sm"
            asChild
          >
            <Link href={`/universities/${university.id}`}>
              <Eye className="h-4 w-4" />
            </Link>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            asChild
          >
            <Link href={`/universities/${university.id}/edit`}>
              <Edit className="h-4 w-4" />
            </Link>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            title={t('appearance.buttonLabel')}
            onClick={() => {
              setSelectedUniversityForAppearance(university);
              setAppearanceModalOpen(true);
            }}
          >
            <Palette className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            title={t('trustedOrigins.buttonLabel')}
            onClick={() => {
              setSelectedUniversityForOrigins(university);
              setOriginsModalOpen(true);
            }}
          >
            <Link2 className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleDelete(university.id)}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      )
    }
  ];

  const handleDelete = async (id: number) => {
    confirm({
      title: t('deleteConfirm'),
      description: t('deleteConfirm'),
      variant: 'destructive',
      confirmText: tCommon('buttons.delete'),
      cancelText: tCommon('buttons.cancel'),
      onConfirm: async () => {
        try {
          const { apiClient } = await import('@/lib/api');
          await apiClient.deleteUniversity(id);
          window.location.reload();
        } catch (error) {
          console.error('Erro ao deletar universidade:', error);
          toast.error(t('deleteError'));
        }
      }
    });
  };

  const handleAppearanceSave = async (data: {
    widgetPrimaryColor: string | null;
    widgetSecondaryColor: string | null;
    widgetDefaultTheme: string;
    widgetBubbleOpacity: number | null;
  }) => {
    if (!selectedUniversityForAppearance) return;
    try {
      const { apiClient } = await import('@/lib/api');
      await apiClient.updateUniversityAppearance(selectedUniversityForAppearance.id, data);
      toast.success(t('appearance.saveSuccess'));
      refetch();
    } catch (error) {
      console.error('Error saving university appearance:', error);
      toast.error(t('appearance.saveError'));
      throw error; // re-throw so modal stays open
    }
  };

  const handleSortChange = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  // Get universities from API response (already paginated/filtered by server)
  const universities = universitiesResponse?.items || [];

  // Handle API error
  if (error) {
    console.error('Error fetching universities:', error);
  }

  // Sort universities client-side (TODO: add server-side sorting support)
  const sortedUniversities = [...universities].sort((a, b) => {
    if (!sortColumn || !sortDirection) return 0;

    const aValue = a[sortColumn as keyof University];
    const bValue = b[sortColumn as keyof University];

    if (aValue === null || aValue === undefined) return 1;
    if (bValue === null || bValue === undefined) return -1;

    const result = aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
    return sortDirection === 'asc' ? result : -result;
  });

  return (
    <SuperAdminOnly>
      <div className="space-y-6">
        <PageHeader
          title={t('title')}
          description={t('description')}
          breadcrumbs={breadcrumbs}
          actions={
            <div className="flex gap-2">
              <Button variant="outline" asChild>
                <Link href="/courses">
                  {t('viewAllCourses')}
                </Link>
              </Button>
              <Button asChild>
                <Link href="/universities/create">
                  <Plus className="mr-2 h-4 w-4" />
                  {t('createButton')}
                </Link>
              </Button>
            </div>
          }
        />

      <DataTable
        data={sortedUniversities}
        columns={columns}
        loading={loading}
        search={{
          value: searchTerm,
          placeholder: t('searchPlaceholder'),
          onSearchChange: setSearchTerm
        }}
        pagination={{
          page,
          limit,
          total: universitiesResponse?.total || 0,
          onPageChange: setPage,
          onLimitChange: setLimit
        }}
        sorting={{
          column: sortColumn,
          direction: sortDirection,
          onSortChange: handleSortChange
        }}
        emptyMessage={t('emptyMessage')}
        onRowClick={(university) => router.push(`/universities/${university.id}`)}
      />
      {dialog}
    </div>

    {selectedUniversityForAppearance && (
      <UniversityAppearanceModal
        open={appearanceModalOpen}
        onClose={() => {
          setAppearanceModalOpen(false);
          setSelectedUniversityForAppearance(null);
        }}
        universityId={selectedUniversityForAppearance.id}
        universityName={selectedUniversityForAppearance.name}
        initialPrimaryColor={selectedUniversityForAppearance.widgetPrimaryColor}
        initialSecondaryColor={selectedUniversityForAppearance.widgetSecondaryColor}
        initialDefaultTheme={selectedUniversityForAppearance.widgetDefaultTheme}
        initialBubbleOpacity={selectedUniversityForAppearance.widgetBubbleOpacity}
        onSave={handleAppearanceSave}
      />
    )}

    {selectedUniversityForOrigins && (
      <TrustedOriginsModal
        open={originsModalOpen}
        onClose={() => {
          setOriginsModalOpen(false);
          setSelectedUniversityForOrigins(null);
        }}
        universityId={selectedUniversityForOrigins.id}
        universityName={selectedUniversityForOrigins.name}
      />
    )}
    </SuperAdminOnly>
  );
}