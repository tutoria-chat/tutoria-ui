'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useAuth } from './auth-provider';
import { useTranslations } from 'next-intl';

export function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const t = useTranslations('auth.login');
  const tMfa = useTranslations('auth.mfa');
  const tCommon = useTranslations('common');

  const { login, verifyMfa } = useAuth();
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const result = await login(email, password);

      if (result.success) {
        router.push('/dashboard');
      } else if (result.mfaRequired && result.mfaToken) {
        setMfaToken(result.mfaToken);
        setCode('');
      } else {
        setError(result.error || t('loginFailed'));
      }
    } catch (error) {
      setError(t('unexpectedError'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaToken) return;
    setError('');
    setIsLoading(true);
    try {
      const result = await verifyMfa(mfaToken, code.trim());
      if (result.success) router.push('/dashboard');
      else setError(result.error || tMfa('invalidCode'));
    } catch {
      setError(t('unexpectedError'));
    } finally {
      setIsLoading(false);
    }
  };

  if (mfaToken) {
    return (
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-4">
          <div className="flex justify-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ShieldCheck aria-hidden="true" className="h-6 w-6" />
            </span>
          </div>
          <CardTitle className="text-center text-2xl font-bold">{tMfa('title')}</CardTitle>
          <CardDescription className="text-center text-base">{tMfa('description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleMfaSubmit} className="space-y-4">
            <FormField>
              <FormItem>
                <FormLabel htmlFor="mfa-code">{tMfa('codeLabel')}</FormLabel>
                <Input
                  id="mfa-code"
                  inputMode="text"
                  autoComplete="one-time-code"
                  autoFocus
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="123 456"
                  maxLength={20}
                  required
                  disabled={isLoading}
                  className="text-center text-lg tracking-[0.3em]"
                />
                <p className="text-xs text-muted-foreground">{tMfa('backupHint')}</p>
              </FormItem>
            </FormField>
            {error && <FormMessage>{error}</FormMessage>}
            <Button type="submit" className="w-full" disabled={isLoading || code.trim().length < 6}>
              {isLoading ? t('submitting') : tMfa('submit')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => { setMfaToken(null); setError(''); setPassword(''); }}
            >
              {tMfa('back')}
            </Button>
          </form>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="space-y-4">
        <div className="flex justify-center">
          <Image
            src="/Color_01.png"
            alt="Tutoria Logo"
            width={200}
            height={72}
            priority
            quality={100}
            sizes="200px"
            className="h-16 w-auto"
          />
        </div>
        <CardTitle className="text-2xl font-bold text-center">
          {t('title')}
        </CardTitle>
        <CardDescription className="text-center text-base">
          {t('description')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField>
            <FormItem>
              <FormLabel htmlFor="email">{t('emailLabel')}</FormLabel>
              <Input
                id="email"
                type="text"
                placeholder={t('emailPlaceholder')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isLoading}
              />
            </FormItem>
          </FormField>

          <FormField>
            <FormItem>
              <FormLabel htmlFor="password">{t('passwordLabel')}</FormLabel>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder={t('passwordPlaceholder')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={isLoading}
                  className="pr-10 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden [&::-webkit-credentials-auto-fill-button]:hidden"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? tCommon('hidePassword') : tCommon('showPassword')}
                  aria-pressed={showPassword}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <Eye aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
              </div>
            </FormItem>
          </FormField>

          {error && (
            <FormMessage>
              {error}
            </FormMessage>
          )}

          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-sm text-muted-foreground hover:text-primary transition-colors"
            >
              {t('forgotPassword')}
            </Link>
          </div>

          <Button
            type="submit"
            className="w-full"
            disabled={isLoading}
          >
            {isLoading ? t('submitting') : t('submitButton')}
          </Button>
        </form>

        <div className="mt-4 text-center text-sm text-muted-foreground">
          {t('noAccount')}{' '}
          <Link href="/signup" className="text-primary font-medium hover:underline">
            {t('signUp')}
          </Link>
        </div>

        <div className="mt-6 text-center text-xs text-muted-foreground">
          <p>{t('copyright', { year: new Date().getFullYear() })}</p>
        </div>
      </CardContent>
    </Card>
  );
}