'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { PageHeader } from '@/components/layout/page-header';
import { SuperAdminOnly } from '@/components/auth/role-guard';
import { Loading } from '@/components/ui/loading-spinner';
import { apiClient } from '@/lib/api';
import { GradingModeCard } from '@/components/universities/GradingModeCard';
import { GradingLimitsCard } from '@/components/universities/GradingLimitsCard';
import { formatCNPJ, formatBrazilianPhone, formatCEP, fetchViaCEP } from '@/lib/utils';
import { ArrowLeft, Loader2 } from 'lucide-react';
import type { University, UniversityUpdate, BreadcrumbItem } from '@/lib/types';

export default function EditUniversityPage() {
  const router = useRouter();
  const params = useParams();
  const t = useTranslations('universities.form');
  const tCommon = useTranslations('common');
  const tTiers = useTranslations('universities.subscription');
  const universityId = Number(params.id);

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

  return (
    <SuperAdminOnly>
      <div className="space-y-6">
        <PageHeader
          title={t('editTitle')}
          description={t('editDescription')}
          breadcrumbs={breadcrumbs}
          actions={
            <Button
              variant="outline"
              onClick={() => router.back()}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              {t('back')}
            </Button>
          }
        />

        <div className="flex justify-center">
          <Card className="max-w-4xl w-full">
            <CardHeader>
              <CardTitle>{t('universityInfo')}</CardTitle>
            </CardHeader>
            <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="name" className="block text-sm font-medium mb-1">
                  {t('nameLabel')}
                </label>
                <Input
                  id="name"
                  type="text"
                  value={formData.name || ''}
                  onChange={(e) => handleChange('name', e.target.value)}
                  placeholder={t('namePlaceholder')}
                  className={errors.name ? 'border-destructive' : ''}
                  maxLength={255}
                />
                {errors.name && (
                  <p className="text-sm text-destructive mt-1">{errors.name}</p>
                )}
              </div>

              <div>
                <label htmlFor="code" className="block text-sm font-medium mb-1">
                  {t('codeLabel')}
                </label>
                <Input
                  id="code"
                  type="text"
                  value={formData.code || ''}
                  onChange={(e) => handleChange('code', e.target.value)}
                  placeholder={t('codePlaceholder')}
                  className={errors.code ? 'border-destructive' : ''}
                  maxLength={50}
                  required
                />
                {errors.code && (
                  <p className="text-sm text-destructive mt-1">{errors.code}</p>
                )}
              </div>

              <div>
                <label htmlFor="description" className="block text-sm font-medium mb-1">
                  {t('descriptionLabel')}
                </label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => handleChange('description', e.target.value)}
                  placeholder={t('descriptionPlaceholder')}
                  rows={4}
                />
              </div>

              {/* Subscription Tier Section */}
              <div className="pt-6 border-t">
                <h3 className="text-lg font-medium mb-4">{tTiers('title')}</h3>
                <div>
                  <label htmlFor="subscriptionTier" className="block text-sm font-medium mb-1">
                    {tTiers('tierLabel')}
                  </label>
                  <Select
                    value={formData.subscriptionTier?.toString() || '3'}
                    onValueChange={(value) => handleChange('subscriptionTier', parseInt(value))}
                  >
                    <SelectTrigger id="subscriptionTier" className="w-full">
                      <SelectValue placeholder={tTiers('selectPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">
                        <div className="flex flex-col">
                          <span className="font-medium">{tTiers('tierStarter')}</span>
                          <span className="text-sm text-muted-foreground">{tTiers('tierStarterDesc')}</span>
                        </div>
                      </SelectItem>
                      <SelectItem value="2">
                        <div className="flex flex-col">
                          <span className="font-medium">{tTiers('tierProfessional')}</span>
                          <span className="text-sm text-muted-foreground">{tTiers('tierProfessionalDesc')}</span>
                        </div>
                      </SelectItem>
                      <SelectItem value="3">
                        <div className="flex flex-col">
                          <span className="font-medium">{tTiers('tierBusiness')}</span>
                          <span className="text-sm text-muted-foreground">{tTiers('tierBusinessDesc')}</span>
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-sm text-muted-foreground mt-2">{tTiers('tierHelpText')}</p>
                </div>

                {/* Enterprise Configuration */}
                <div className="mt-6 p-4 border rounded-lg bg-muted/30">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <label htmlFor="isEnterprise" className="text-sm font-medium">
                        {tTiers('isEnterpriseLabel')}
                      </label>
                      <p className="text-xs text-muted-foreground">
                        {tTiers('isEnterpriseHelp')}
                      </p>
                    </div>
                    <Switch
                      id="isEnterprise"
                      checked={isEnterprise}
                      onCheckedChange={setIsEnterprise}
                    />
                  </div>
                  {/* Assignments — available on all plans, not just enterprise */}
                  <div className="flex items-center justify-between p-3 border rounded-md bg-background mt-3">
                    <div>
                      <label htmlFor="hasAssignments" className="text-sm font-medium">
                        {tTiers('hasAssignmentsLabel')}
                      </label>
                      <p className="text-xs text-muted-foreground">
                        {tTiers('hasAssignmentsHelp')}
                      </p>
                    </div>
                    <Switch
                      id="hasAssignments"
                      checked={hasAssignments}
                      onCheckedChange={setHasAssignments}
                    />
                  </div>
                  {/* Tutor (widget) — off for a grading-only customer (Moodle correction + integrity) */}
                  <div className="flex items-center justify-between p-3 border rounded-md bg-background mt-3">
                    <div>
                      <label htmlFor="hasTutorChat" className="text-sm font-medium">
                        {tTiers('hasTutorChatLabel')}
                      </label>
                      <p className="text-xs text-muted-foreground">
                        {tTiers('hasTutorChatHelp')}
                      </p>
                    </div>
                    <Switch
                      id="hasTutorChat"
                      checked={hasTutorChat}
                      onCheckedChange={setHasTutorChat}
                    />
                  </div>
                  {hasTutorChat && (
                    <div className="flex items-center justify-between gap-4 p-3 border rounded-md bg-background mt-3">
                      <div>
                        <label htmlFor="dailyChatMessageLimit" className="text-sm font-medium">
                          {tTiers('dailyChatMessageLimitLabel')}
                        </label>
                        <p className="text-xs text-muted-foreground">
                          {tTiers('dailyChatMessageLimitHelp')}
                        </p>
                      </div>
                      <Input
                        id="dailyChatMessageLimit"
                        type="number"
                        min={1}
                        max={1000}
                        className="w-24"
                        value={dailyChatMessageLimit}
                        onChange={(e) => setDailyChatMessageLimit(e.target.value)}
                      />
                    </div>
                  )}
                  {/* Provas — graded exams module (contracted separately) */}
                  <div className="flex items-center justify-between p-3 border rounded-md bg-background mt-3">
                    <div>
                      <label htmlFor="hasExams" className="text-sm font-medium">
                        {tTiers('hasExamsLabel')}
                      </label>
                      <p className="text-xs text-muted-foreground">
                        {tTiers('hasExamsHelp')}
                      </p>
                    </div>
                    <Switch
                      id="hasExams"
                      checked={hasExams}
                      onCheckedChange={setHasExams}
                    />
                  </div>
                  {/* AI Quizzes — university-level override of the plan feature */}
                  <div className="flex items-center justify-between p-3 border rounded-md bg-background mt-3">
                    <div>
                      <label htmlFor="hasAIQuizzes" className="text-sm font-medium">
                        {tTiers('hasAIQuizzesLabel')}
                      </label>
                      <p className="text-xs text-muted-foreground">
                        {tTiers('hasAIQuizzesHelp')}
                      </p>
                    </div>
                    <Switch
                      id="hasAIQuizzes"
                      checked={hasAIQuizzes}
                      onCheckedChange={setHasAIQuizzes}
                    />
                  </div>

                  {isEnterprise && (
                    <div className="space-y-4 mt-4">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <label htmlFor="maxCourses" className="block text-sm font-medium mb-1">
                            {tTiers('maxCoursesLabel')}
                          </label>
                          <Input
                            id="maxCourses"
                            type="number"
                            min={0}
                            value={maxCourses}
                            onChange={(e) => setMaxCourses(parseInt(e.target.value) || 0)}
                            placeholder={tTiers('maxCoursesPlaceholder')}
                          />
                          <p className="text-xs text-muted-foreground mt-1">{tTiers('maxCoursesHelp')}</p>
                        </div>
                        <div>
                          <label htmlFor="maxModules" className="block text-sm font-medium mb-1">
                            {tTiers('maxModulesLabel')}
                          </label>
                          <Input
                            id="maxModules"
                            type="number"
                            min={0}
                            value={maxModules}
                            onChange={(e) => setMaxModules(parseInt(e.target.value) || 0)}
                            placeholder={tTiers('maxModulesPlaceholder')}
                          />
                          <p className="text-xs text-muted-foreground mt-1">{tTiers('maxModulesHelp')}</p>
                        </div>
                        <div>
                          <label htmlFor="maxStudents" className="block text-sm font-medium mb-1">
                            {tTiers('maxStudentsLabel')}
                          </label>
                          <Input
                            id="maxStudents"
                            type="number"
                            min={0}
                            value={maxStudents}
                            onChange={(e) => setMaxStudents(parseInt(e.target.value) || 0)}
                            placeholder={tTiers('maxStudentsPlaceholder')}
                          />
                          <p className="text-xs text-muted-foreground mt-1">{tTiers('maxStudentsHelp')}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Contact Information Section */}
              <div className="pt-6 border-t">
                <h3 className="text-lg font-medium mb-4">{t('contactInfo')}</h3>

                <div className="space-y-4">
                  {/* Postal Code / CEP Lookup */}
                  <div>
                    <label htmlFor="postalCode" className="block text-sm font-medium mb-1">
                      {t('cepLabel')}
                    </label>
                    <div className="relative">
                      <Input
                        id="postalCode"
                        type="text"
                        value={addressFields.postalCode}
                        onChange={(e) => handleCEPChange(e.target.value)}
                        placeholder={t('cepPlaceholder')}
                        maxLength={20}
                      />
                      {isFetchingCEP && (
                        <div className="absolute right-3 top-1/2 -translate-y-1/2">
                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {t('cepHelpText')}
                    </p>
                  </div>

                  {/* Street and Number */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2">
                      <label htmlFor="street" className="block text-sm font-medium mb-1">
                        {t('streetLabel')}
                      </label>
                      <Input
                        id="street"
                        type="text"
                        value={addressFields.street}
                        onChange={(e) => handleAddressFieldChange('street', e.target.value)}
                        placeholder={t('streetPlaceholder')}
                        maxLength={200}
                      />
                    </div>
                    <div>
                      <label htmlFor="streetNumber" className="block text-sm font-medium mb-1">
                        {t('streetNumberLabel')}
                      </label>
                      <Input
                        id="streetNumber"
                        type="text"
                        value={addressFields.streetNumber}
                        onChange={(e) => handleAddressFieldChange('streetNumber', e.target.value)}
                        placeholder={t('streetNumberPlaceholder')}
                        maxLength={20}
                      />
                    </div>
                  </div>

                  {/* Complement */}
                  <div>
                    <label htmlFor="complement" className="block text-sm font-medium mb-1">
                      {t('complementLabel')}
                    </label>
                    <Input
                      id="complement"
                      type="text"
                      value={addressFields.complement}
                      onChange={(e) => handleAddressFieldChange('complement', e.target.value)}
                      placeholder={t('complementPlaceholder')}
                      maxLength={100}
                    />
                  </div>

                  {/* Neighborhood, City, State */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="neighborhood" className="block text-sm font-medium mb-1">
                        {t('neighborhoodLabel')}
                      </label>
                      <Input
                        id="neighborhood"
                        type="text"
                        value={addressFields.neighborhood}
                        onChange={(e) => handleAddressFieldChange('neighborhood', e.target.value)}
                        placeholder={t('neighborhoodPlaceholder')}
                        maxLength={100}
                      />
                    </div>
                    <div>
                      <label htmlFor="city" className="block text-sm font-medium mb-1">
                        {t('cityLabel')}
                      </label>
                      <Input
                        id="city"
                        type="text"
                        value={addressFields.city}
                        onChange={(e) => handleAddressFieldChange('city', e.target.value)}
                        placeholder={t('cityPlaceholder')}
                        maxLength={100}
                      />
                    </div>
                    <div>
                      <label htmlFor="state" className="block text-sm font-medium mb-1">
                        {t('stateLabel')}
                      </label>
                      <Input
                        id="state"
                        type="text"
                        value={addressFields.state}
                        onChange={(e) => handleAddressFieldChange('state', e.target.value)}
                        placeholder={t('statePlaceholder')}
                        maxLength={2}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="taxId" className="block text-sm font-medium mb-1">
                      {t('taxIdLabel')}
                    </label>
                    <Input
                      id="taxId"
                      type="text"
                      value={formData.taxId || ''}
                      onChange={(e) => handleChange('taxId', formatCNPJ(e.target.value))}
                      placeholder={t('taxIdPlaceholder')}
                      maxLength={18}
                    />
                  </div>

                  <div>
                    <label htmlFor="contactEmail" className="block text-sm font-medium mb-1">
                      {t('contactEmailLabel')}
                    </label>
                    <Input
                      id="contactEmail"
                      type="email"
                      value={formData.contactEmail || ''}
                      onChange={(e) => handleChange('contactEmail', e.target.value)}
                      placeholder={t('contactEmailPlaceholder')}
                      maxLength={255}
                    />
                  </div>

                  <div>
                    <label htmlFor="contactPhone" className="block text-sm font-medium mb-1">
                      {t('contactPhoneLabel')}
                    </label>
                    <Input
                      id="contactPhone"
                      type="tel"
                      value={formData.contactPhone || ''}
                      onChange={(e) => handleChange('contactPhone', formatBrazilianPhone(e.target.value))}
                      placeholder={t('contactPhonePlaceholder')}
                      maxLength={15}
                    />
                  </div>

                  <div>
                    <label htmlFor="contactPerson" className="block text-sm font-medium mb-1">
                      {t('contactPersonLabel')}
                    </label>
                    <Input
                      id="contactPerson"
                      type="text"
                      value={formData.contactPerson || ''}
                      onChange={(e) => handleChange('contactPerson', e.target.value)}
                      placeholder={t('contactPersonPlaceholder')}
                      maxLength={200}
                    />
                  </div>

                  <div>
                    <label htmlFor="website" className="block text-sm font-medium mb-1">
                      {t('websiteLabel')}
                    </label>
                    <Input
                      id="website"
                      type="url"
                      value={formData.website || ''}
                      onChange={(e) => handleChange('website', e.target.value)}
                      placeholder={t('websitePlaceholder')}
                      maxLength={255}
                    />
                  </div>
                </div>
              </div>

              {errors.submit && (
                <p className="text-sm text-destructive">{errors.submit}</p>
              )}

              <div className="flex gap-3 pt-4">
                <Button type="submit" disabled={isLoading}>
                  {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {isLoading ? t('updating') : t('update')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.back()}
                  disabled={isLoading}
                >
                  {t('cancel')}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
        <GradingModeCard universityId={Number(universityId)} />
        <GradingLimitsCard universityId={Number(universityId)} />
        </div>
      </div>
    </SuperAdminOnly>
  );
}