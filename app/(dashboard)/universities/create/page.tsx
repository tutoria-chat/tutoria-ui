'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TierPicker } from '@/components/universities/tier-picker';
import { Switch } from '@/components/ui/switch';
import { PageHeader } from '@/components/layout/page-header';
import { SuperAdminOnly } from '@/components/auth/role-guard';
import { apiClient, ApiError } from '@/lib/api';
import { formatCNPJ, formatBrazilianPhone, formatCEP, fetchViaCEP } from '@/lib/utils';
import { ArrowLeft, Loader2, Search } from 'lucide-react';
import type { UniversityCreate, BreadcrumbItem } from '@/lib/types';

export default function CreateUniversityPage() {
  const router = useRouter();
  const t = useTranslations('universities.form');
  const tTiers = useTranslations('universities.subscription');
  const [formData, setFormData] = useState<UniversityCreate>({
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
  // Modules and the daily message limit (sent on create; the API keeps its defaults otherwise)
  const [hasTutorChat, setHasTutorChat] = useState(true);
  const [hasAssignments, setHasAssignments] = useState(false);
  const [hasExams, setHasExams] = useState(false);
  const [hasAIQuizzes, setHasAIQuizzes] = useState(false);
  const [dailyChatMessageLimit, setDailyChatMessageLimit] = useState('75');
  const [maxCourses, setMaxCourses] = useState<number>(0);
  const [maxModules, setMaxModules] = useState<number>(0);
  const [maxStudents, setMaxStudents] = useState<number>(0);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingCEP, setIsFetchingCEP] = useState(false);

  const breadcrumbs: BreadcrumbItem[] = [
    { label: t('breadcrumb'), href: '/universities' },
    { label: t('breadcrumbCreate'), isCurrentPage: true }
  ];

  const handleChange = (field: keyof UniversityCreate, value: string | number) => {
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

    if (!formData.name.trim()) {
      newErrors.name = t('nameRequired');
    }

    if (!formData.code.trim()) {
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
      await apiClient.createUniversity({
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
        hasTutorChat,
        hasAssignments,
        hasExams,
        hasAIQuizzes,
        dailyChatMessageLimit: Math.min(1000, Math.max(1, parseInt(dailyChatMessageLimit, 10) || 75)),
        maxCourses: isEnterprise ? maxCourses : null,
        maxModules: isEnterprise ? maxModules : null,
        maxStudents: isEnterprise ? maxStudents : null,
      });
      router.push('/universities');
    } catch (error) {
      console.error('Failed to create university:', error);
      if (error instanceof ApiError && error.isValidationError && error.validationErrors) {
        // Map backend field names (PascalCase) to frontend field names (camelCase)
        const fieldErrors: Record<string, string> = {};
        for (const [field, messages] of Object.entries(error.validationErrors)) {
          const camelField = field.charAt(0).toLowerCase() + field.slice(1);
          fieldErrors[camelField] = messages[0];
        }
        setErrors(fieldErrors);
      } else if (error instanceof ApiError) {
        setErrors({ submit: error.message });
      } else {
        setErrors({ submit: t('createError') });
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SuperAdminOnly>
      <div className="space-y-6">
        <PageHeader
          title={t('createTitle')}
          description={t('createDescription')}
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

        <div>
          <Card className="max-w-7xl w-full">
            <CardHeader>
              <CardTitle>{t('universityInfo')}</CardTitle>
            </CardHeader>
            <CardContent>
            <form onSubmit={handleSubmit} className="grid items-start gap-x-8 gap-y-4 lg:grid-cols-2 lg:[&>*:has(textarea)]:col-span-2 lg:[&>*:last-child]:col-span-2 lg:[&>p]:col-span-2">
              <div>
                <label htmlFor="name" className="block text-sm font-medium mb-1">
                  {t('nameLabel')}
                </label>
                <Input
                  id="name"
                  type="text"
                  value={formData.name}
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
                  value={formData.code}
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
                <div className="space-y-2">
                  <TierPicker value={formData.subscriptionTier ?? 3} onChange={(tier) => handleChange('subscriptionTier', tier)} />
                  <p className="text-sm text-muted-foreground">{tTiers('tierHelpText')}</p>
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
                  {isEnterprise && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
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
                  )}
                </div>
              </div>

              {/* Modules and daily message limit */}
              <div className="pt-6 border-t">
                <h3 className="text-lg font-medium mb-4">{t('featuresTitle')}</h3>
                <div className="grid gap-3 md:grid-cols-2">
                  {([
                    ['hasTutorChat', tTiers('hasTutorChatLabel'), tTiers('hasTutorChatHelp'), hasTutorChat, setHasTutorChat],
                    ['hasAssignments', tTiers('hasAssignmentsLabel'), tTiers('hasAssignmentsHelp'), hasAssignments, setHasAssignments],
                    ['hasExams', tTiers('hasExamsLabel'), tTiers('hasExamsHelp'), hasExams, setHasExams],
                    ['hasAIQuizzes', tTiers('hasAIQuizzesLabel'), tTiers('hasAIQuizzesHelp'), hasAIQuizzes, setHasAIQuizzes],
                  ] as [string, string, string, boolean, (v: boolean) => void][]).map(([id, label, help, checked, onChange]) => (
                    <div key={id} className="flex flex-col gap-3 rounded-lg border p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <label htmlFor={id} className="text-sm font-medium">{label}</label>
                          <p className="text-sm text-muted-foreground">{help}</p>
                        </div>
                        <Switch id={id} checked={checked} onCheckedChange={onChange} />
                      </div>
                      {id === 'hasTutorChat' && hasTutorChat && (
                        <div className="flex items-center justify-between gap-3 border-t pt-3">
                          <label htmlFor="dailyChatMessageLimit" className="text-sm text-muted-foreground">{tTiers('dailyChatMessageLimitLabel')}</label>
                          <Input id="dailyChatMessageLimit" type="number" min={1} max={1000} className="w-24" value={dailyChatMessageLimit}
                            onChange={(e) => setDailyChatMessageLimit(e.target.value)} />
                        </div>
                      )}
                    </div>
                  ))}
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
                      value={formData.taxId}
                      onChange={(e) => handleChange('taxId', formatCNPJ(e.target.value))}
                      placeholder={t('taxIdPlaceholder')}
                      className={errors.taxId ? 'border-destructive' : ''}
                      maxLength={18}
                    />
                    {errors.taxId && (
                      <p className="text-sm text-destructive mt-1">{errors.taxId}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="contactEmail" className="block text-sm font-medium mb-1">
                      {t('contactEmailLabel')}
                    </label>
                    <Input
                      id="contactEmail"
                      type="email"
                      value={formData.contactEmail}
                      onChange={(e) => handleChange('contactEmail', e.target.value)}
                      placeholder={t('contactEmailPlaceholder')}
                      className={errors.contactEmail ? 'border-destructive' : ''}
                      maxLength={255}
                    />
                    {errors.contactEmail && (
                      <p className="text-sm text-destructive mt-1">{errors.contactEmail}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="contactPhone" className="block text-sm font-medium mb-1">
                      {t('contactPhoneLabel')}
                    </label>
                    <Input
                      id="contactPhone"
                      type="tel"
                      value={formData.contactPhone}
                      onChange={(e) => handleChange('contactPhone', formatBrazilianPhone(e.target.value))}
                      placeholder={t('contactPhonePlaceholder')}
                      className={errors.contactPhone ? 'border-destructive' : ''}
                      maxLength={15}
                    />
                    {errors.contactPhone && (
                      <p className="text-sm text-destructive mt-1">{errors.contactPhone}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="contactPerson" className="block text-sm font-medium mb-1">
                      {t('contactPersonLabel')}
                    </label>
                    <Input
                      id="contactPerson"
                      type="text"
                      value={formData.contactPerson}
                      onChange={(e) => handleChange('contactPerson', e.target.value)}
                      placeholder={t('contactPersonPlaceholder')}
                      className={errors.contactPerson ? 'border-destructive' : ''}
                      maxLength={200}
                    />
                    {errors.contactPerson && (
                      <p className="text-sm text-destructive mt-1">{errors.contactPerson}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="website" className="block text-sm font-medium mb-1">
                      {t('websiteLabel')}
                    </label>
                    <Input
                      id="website"
                      type="url"
                      value={formData.website}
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
                  {isLoading ? t('creating') : t('create')}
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
        </div>
      </div>
    </SuperAdminOnly>
  );
}