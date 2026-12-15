'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { PageHeader } from '@/components/layout/page-header';
import { SuperAdminOnly } from '@/components/auth/role-guard';
import { Loading } from '@/components/ui/loading-spinner';
import { apiClient } from '@/lib/api';
import { GradingModeCard } from '@/components/universities/GradingModeCard';
import { GradingLimitsCard } from '@/components/universities/GradingLimitsCard';
import { formatCNPJ, formatBrazilianPhone, formatCEP, fetchViaCEP } from '@/lib/utils';
import { Building2, ClipboardCheck, Layers, Loader2 } from 'lucide-react';
import { SectionNav } from '@/components/layout/section-nav';
import type { University, UniversityUpdate, BreadcrumbItem } from '@/lib/types';

export default function EditUniversityPage() {
  const router = useRouter();
  const params = useParams();
  const t = useTranslations('universities.form');
  const tCommon = useTranslations('common');
  const tTiers = useTranslations('universities.subscription');
  const universityId = Number(params.id);
  const searchParams = useSearchParams();
  const SECTIONS = ['details', 'plan', 'grading'] as const;
  type EditSection = (typeof SECTIONS)[number];
  const requestedSection = searchParams.get('section');
  const section: EditSection = (SECTIONS as readonly string[]).includes(requestedSection ?? '') ? (requestedSection as EditSection) : 'details';

  const [university, setUniversity] = useState<University | null>(null);
  const [formData, setFormData] = useState<UniversityUpdate>({
    name: '',
    code: '',
    description: '',
    address: '',
    taxId: '',
    contactEmail: '',
    contactPhone: '',
    contactPerson: '',
    website: '',
    subscriptionTier: 3,
  });

  // Separate address fields
  const [addressFields, setAddressFields] = useState({
    postalCode: '',
    street: '',
    streetNumber: '',
    complement: '',
    neighborhood: '',
    city: '',
    state: '',
    country: 'Brazil',
  });

  // Enterprise fields (super_admin only)
  const [isEnterprise, setIsEnterprise] = useState(false);
  const [hasAssignments, setHasAssignments] = useState(false);
  const [hasAIQuizzes, setHasAIQuizzes] = useState(false);
  const [hasTutorChat, setHasTutorChat] = useState(true);
  const [hasExams, setHasExams] = useState(false);
  const [dailyChatMessageLimit, setDailyChatMessageLimit] = useState('75');
  const [maxCourses, setMaxCourses] = useState<number>(0);
  const [maxModules, setMaxModules] = useState<number>(0);
  const [maxStudents, setMaxStudents] = useState<number>(0);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isFetchingCEP, setIsFetchingCEP] = useState(false);

  const loadUniversity = useCallback(async () => {
    setIsLoadingData(true);
    try {
      const data = await apiClient.getUniversity(universityId);
      setUniversity(data);
      setFormData({
        name: data.name,
        code: data.code,
        description: data.description || '',
        address: data.address || '',
        taxId: data.taxId ? formatCNPJ(data.taxId) : '',
        contactEmail: data.contactEmail || '',
        contactPhone: data.contactPhone ? formatBrazilianPhone(data.contactPhone) : '',
        contactPerson: data.contactPerson || '',
        website: data.website || '',
        subscriptionTier: data.subscriptionTier || 3,
      });
      // Populate address fields
      setAddressFields({
        postalCode: data.postalCode ? formatCEP(data.postalCode) : '',
        street: data.street || '',
        streetNumber: data.streetNumber || '',
        complement: data.complement || '',
        neighborhood: data.neighborhood || '',
        city: data.city || '',
        state: data.state || '',
        country: data.country || 'Brazil',
      });
      // Populate enterprise/plan limits
      setIsEnterprise(data.isEnterprise || false);
      setHasAssignments(data.hasAssignments || false);
      setHasAIQuizzes(data.hasAIQuizzes || false);
      setHasTutorChat(data.hasTutorChat ?? true);
      setHasExams(data.hasExams ?? false);
      setDailyChatMessageLimit(String(data.dailyChatMessageLimit ?? 75));
      setMaxCourses(data.maxCourses ?? 999);
      setMaxModules(data.maxModules ?? 9999);
      setMaxStudents(data.maxStudents ?? 0);
    } catch (error) {
      console.error('Failed to load university:', error);
      setErrors({ load: t('loadError') });
    } finally {
      setIsLoadingData(false);
    }
  }, [universityId, t]);

  useEffect(() => {
    loadUniversity();
  }, [loadUniversity]);

  const breadcrumbs: BreadcrumbItem[] = [
    { label: t('breadcrumb'), href: '/universities' },
    { label: university?.name || tCommon('loading'), href: `/universities/${universityId}` },
    { label: t('breadcrumbEdit'), isCurrentPage: true }
  ];

  const handleChange = (field: keyof UniversityUpdate, value: string | number) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const handleAddressFieldChange = (field: keyof typeof addressFields, value: string) => {
    setAddressFields(prev => ({ ...prev, [field]: value }));
  };

  const handleCEPChange = async (value: string) => {
    const formatted = formatCEP(value);
    handleAddressFieldChange('postalCode', formatted);

    // Only fetch when we have exactly 8 digits (Brazilian CEP)
    const cleanCEP = formatted.replace(/\D/g, '');
    if (cleanCEP.length === 8) {
      setIsFetchingCEP(true);
      try {
        const data = await fetchViaCEP(cleanCEP);
        if (data) {
          // Auto-populate fields from ViaCEP, but keep them editable
          setAddressFields(prev => ({
            ...prev,
            street: data.logradouro || prev.street,
            neighborhood: data.bairro || prev.neighborhood,
            city: data.localidade || prev.city,
            state: data.uf || prev.state,
            complement: data.complemento || prev.complement,
          }));
        }
      } catch (error) {
        console.error('Failed to fetch CEP:', error);
      } finally {
        setIsFetchingCEP(false);
      }
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.name?.trim()) {
      newErrors.name = t('nameRequired');
    }

    if (!formData.code?.trim()) {
      newErrors.code = t('codeRequired');
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      if (section !== 'details') router.replace(`/universities/${universityId}/edit?section=details`);
      return;
    }

    setIsLoading(true);
    try {
      await apiClient.updateUniversity(universityId, {
        ...formData,
        // Send individual address fields
        postalCode: addressFields.postalCode || null,
        street: addressFields.street || null,
        streetNumber: addressFields.streetNumber || null,
        complement: addressFields.complement || null,
        neighborhood: addressFields.neighborhood || null,
        city: addressFields.city || null,
        state: addressFields.state || null,
        country: addressFields.country || null,
        // Plan limits & enterprise config
        isEnterprise,
        hasAssignments,
        hasAIQuizzes,
        hasTutorChat,
        hasExams,
        dailyChatMessageLimit: Math.min(1000, Math.max(1, parseInt(dailyChatMessageLimit, 10) || 75)),
        maxCourses: isEnterprise ? maxCourses : null,
        maxModules: isEnterprise ? maxModules : null,
        maxStudents: isEnterprise ? maxStudents : null,
      });
      router.push(`/universities/${universityId}`);
    } catch (error) {
      console.error('Failed to update university:', error);
      setErrors({ submit: t('updateError') });
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoadingData) {
    return (
      <SuperAdminOnly>
        <Loading />
      </SuperAdminOnly>
    );
  }

  if (errors.load) {
    return (
      <SuperAdminOnly>
        <div className="space-y-6">
          <PageHeader
            title={t('loadErrorTitle')}
            description={t('loadErrorDescription')}
            breadcrumbs={breadcrumbs}
          />
          <Card>
            <CardContent className="pt-6">
              <p className="text-destructive">{errors.load}</p>
              <Button onClick={() => router.back()} className="mt-4">
                {t('back')}
              </Button>
            </CardContent>
          </Card>
        </div>
      </SuperAdminOnly>
    );
  }

  const field = (id: string, label: string, input: React.ReactNode, help?: string, error?: string, className?: string) => (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
      {input}
      {help && <p className="mt-1 text-xs text-muted-foreground">{help}</p>}
      {error && <p className="mt-1 text-sm text-destructive">{error}</p>}
    </div>
  );
  const toggle = (id: string, label: string, help: string, checked: boolean, onChange: (v: boolean) => void, extra?: React.ReactNode) => (
    <div className="flex flex-col gap-3 rounded-lg border bg-background p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <label htmlFor={id} className="text-sm font-medium">{label}</label>
          <p className="text-xs text-muted-foreground">{help}</p>
        </div>
        <Switch id={id} checked={checked} onCheckedChange={onChange} />
      </div>
      {extra}
    </div>
  );

  return (
    <SuperAdminOnly>
      <div className="space-y-5">
        <PageHeader
          title={university?.name ? t('editTitleFor', { name: university.name }) : t('editTitle')}
          description={t('editDescription')}
          breadcrumbs={breadcrumbs}
          actions={section !== 'grading' ? (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link href={`/universities/${universityId}`}>{t('cancel')}</Link>
              </Button>
              <Button type="submit" form="university-form" size="sm" disabled={isLoading}>
                {isLoading && <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />}
                {isLoading ? t('updating') : t('save')}
              </Button>
            </div>
          ) : undefined}
        />

        <SectionNav
          label={t('sections.label')}
          active={section}
          items={[
            { key: 'details', label: t('sections.details'), icon: Building2 },
            { key: 'plan', label: t('sections.plan'), icon: Layers },
            { key: 'grading', label: t('sections.grading'), icon: ClipboardCheck },
          ]}
        />

        {/* One form for Dados and Plano: switching section keeps what was typed; Salvar sends both. */}
        <form id="university-form" onSubmit={handleSubmit} hidden={section === 'grading'} className="space-y-4">
          {section === 'details' && (
            <div className="grid items-start gap-4 xl:grid-cols-2">
              <Card className="py-0">
                <CardContent className="space-y-4 p-5">
                  <h2 className="text-base font-semibold">{t('universityInfo')}</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {field('name', t('nameLabel'), (
                      <Input id="name" value={formData.name || ''} onChange={(e) => handleChange('name', e.target.value)} placeholder={t('namePlaceholder')} className={errors.name ? 'border-destructive' : ''} maxLength={255} />
                    ), undefined, errors.name)}
                    {field('code', t('codeLabel'), (
                      <Input id="code" value={formData.code || ''} onChange={(e) => handleChange('code', e.target.value)} placeholder={t('codePlaceholder')} className={errors.code ? 'border-destructive' : ''} maxLength={50} required />
                    ), undefined, errors.code)}
                  </div>
                  {field('description', t('descriptionLabel'), (
                    <Textarea id="description" value={formData.description} onChange={(e) => handleChange('description', e.target.value)} placeholder={t('descriptionPlaceholder')} rows={3} />
                  ))}
                  <div className="grid gap-4 sm:grid-cols-2">
                    {field('taxId', t('taxIdLabel'), (
                      <Input id="taxId" value={formData.taxId || ''} onChange={(e) => handleChange('taxId', formatCNPJ(e.target.value))} placeholder={t('taxIdPlaceholder')} maxLength={18} />
                    ))}
                    {field('website', t('websiteLabel'), (
                      <Input id="website" type="url" value={formData.website || ''} onChange={(e) => handleChange('website', e.target.value)} placeholder={t('websitePlaceholder')} maxLength={255} />
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="py-0">
                <CardContent className="space-y-4 p-5">
                  <h2 className="text-base font-semibold">{t('contactInfo')}</h2>
                  <div className="grid gap-4 sm:grid-cols-3">
                    {field('contactPerson', t('contactPersonLabel'), (
                      <Input id="contactPerson" value={formData.contactPerson || ''} onChange={(e) => handleChange('contactPerson', e.target.value)} placeholder={t('contactPersonPlaceholder')} maxLength={200} />
                    ))}
                    {field('contactEmail', t('contactEmailLabel'), (
                      <Input id="contactEmail" type="email" value={formData.contactEmail || ''} onChange={(e) => handleChange('contactEmail', e.target.value)} placeholder={t('contactEmailPlaceholder')} maxLength={255} />
                    ))}
                    {field('contactPhone', t('contactPhoneLabel'), (
                      <Input id="contactPhone" type="tel" value={formData.contactPhone || ''} onChange={(e) => handleChange('contactPhone', formatBrazilianPhone(e.target.value))} placeholder={t('contactPhonePlaceholder')} maxLength={15} />
                    ))}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)_7rem]">
                    {field('postalCode', t('cepLabel'), (
                      <div className="relative">
                        <Input id="postalCode" value={addressFields.postalCode} onChange={(e) => handleCEPChange(e.target.value)} placeholder={t('cepPlaceholder')} maxLength={20} />
                        {isFetchingCEP && <Loader2 aria-hidden="true" className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
                      </div>
                    ), t('cepHelpText'))}
                    {field('street', t('streetLabel'), (
                      <Input id="street" value={addressFields.street} onChange={(e) => handleAddressFieldChange('street', e.target.value)} placeholder={t('streetPlaceholder')} maxLength={200} />
                    ))}
                    {field('streetNumber', t('streetNumberLabel'), (
                      <Input id="streetNumber" value={addressFields.streetNumber} onChange={(e) => handleAddressFieldChange('streetNumber', e.target.value)} placeholder={t('streetNumberPlaceholder')} maxLength={20} />
                    ))}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_5rem]">
                    {field('complement', t('complementLabel'), (
                      <Input id="complement" value={addressFields.complement} onChange={(e) => handleAddressFieldChange('complement', e.target.value)} placeholder={t('complementPlaceholder')} maxLength={100} />
                    ))}
                    {field('neighborhood', t('neighborhoodLabel'), (
                      <Input id="neighborhood" value={addressFields.neighborhood} onChange={(e) => handleAddressFieldChange('neighborhood', e.target.value)} placeholder={t('neighborhoodPlaceholder')} maxLength={100} />
                    ))}
                    {field('city', t('cityLabel'), (
                      <Input id="city" value={addressFields.city} onChange={(e) => handleAddressFieldChange('city', e.target.value)} placeholder={t('cityPlaceholder')} maxLength={100} />
                    ))}
                    {field('state', t('stateLabel'), (
                      <Input id="state" value={addressFields.state} onChange={(e) => handleAddressFieldChange('state', e.target.value)} placeholder={t('statePlaceholder')} maxLength={2} />
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {section === 'plan' && (
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
              <Card className="py-0">
                <CardContent className="space-y-4 p-5">
                  <h2 className="text-base font-semibold">{tTiers('title')}</h2>
                  {field('subscriptionTier', tTiers('tierLabel'), (
                    <Select value={formData.subscriptionTier?.toString() || '3'} onValueChange={(value) => handleChange('subscriptionTier', parseInt(value))}>
                      <SelectTrigger id="subscriptionTier" className="w-full"><SelectValue placeholder={tTiers('selectPlaceholder')} /></SelectTrigger>
                      <SelectContent>
                        {([['1', 'tierStarter'], ['2', 'tierProfessional'], ['3', 'tierBusiness']] as const).map(([value, key]) => (
                          <SelectItem key={value} value={value}>
                            <span className="font-medium">{tTiers(key)}</span>
                            <span className="ml-2 text-xs text-muted-foreground">{tTiers(`${key}Desc`)}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ), tTiers('tierHelpText'))}
                  {toggle('isEnterprise', tTiers('isEnterpriseLabel'), tTiers('isEnterpriseHelp'), isEnterprise, setIsEnterprise, isEnterprise ? (
                    <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1">
                      {field('maxCourses', tTiers('maxCoursesLabel'), (
                        <Input id="maxCourses" type="number" min={0} value={maxCourses} onChange={(e) => setMaxCourses(parseInt(e.target.value) || 0)} placeholder={tTiers('maxCoursesPlaceholder')} />
                      ), tTiers('maxCoursesHelp'))}
                      {field('maxModules', tTiers('maxModulesLabel'), (
                        <Input id="maxModules" type="number" min={0} value={maxModules} onChange={(e) => setMaxModules(parseInt(e.target.value) || 0)} placeholder={tTiers('maxModulesPlaceholder')} />
                      ), tTiers('maxModulesHelp'))}
                      {field('maxStudents', tTiers('maxStudentsLabel'), (
                        <Input id="maxStudents" type="number" min={0} value={maxStudents} onChange={(e) => setMaxStudents(parseInt(e.target.value) || 0)} placeholder={tTiers('maxStudentsPlaceholder')} />
                      ), tTiers('maxStudentsHelp'))}
                    </div>
                  ) : undefined)}
                </CardContent>
              </Card>

              <Card className="py-0">
                <CardContent className="space-y-4 p-5">
                  <h2 className="text-base font-semibold">{t('featuresTitle')}</h2>
                  <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(18rem,1fr))]">
                    {toggle('hasTutorChat', tTiers('hasTutorChatLabel'), tTiers('hasTutorChatHelp'), hasTutorChat, setHasTutorChat, hasTutorChat ? (
                      <div className="flex items-center justify-between gap-3 border-t pt-3">
                        <label htmlFor="dailyChatMessageLimit" className="text-xs text-muted-foreground">{tTiers('dailyChatMessageLimitLabel')}</label>
                        <Input id="dailyChatMessageLimit" type="number" min={1} max={1000} className="h-8 w-24" value={dailyChatMessageLimit} onChange={(e) => setDailyChatMessageLimit(e.target.value)} />
                      </div>
                    ) : undefined)}
                    {toggle('hasAssignments', tTiers('hasAssignmentsLabel'), tTiers('hasAssignmentsHelp'), hasAssignments, setHasAssignments)}
                    {toggle('hasExams', tTiers('hasExamsLabel'), tTiers('hasExamsHelp'), hasExams, setHasExams)}
                    {toggle('hasAIQuizzes', tTiers('hasAIQuizzesLabel'), tTiers('hasAIQuizzesHelp'), hasAIQuizzes, setHasAIQuizzes)}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {errors.submit && <p className="text-sm text-destructive">{errors.submit}</p>}
        </form>

        {section === 'grading' && (
          <div className="grid items-start gap-4 2xl:grid-cols-2">
            <GradingModeCard universityId={universityId} />
            <GradingLimitsCard universityId={universityId} />
          </div>
        )}
      </div>
    </SuperAdminOnly>
  );
}