'use client';

/**
 * No self-service sign-up: institutions join Tutoria by talking to us. The route
 * stays so old links (login, invitations, e-mails) land on the contact message.
 */
import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CONTACT_EMAIL } from '@/lib/constants';

export default function SignupContactPage() {
  const t = useTranslations('signup');
  const subject = encodeURIComponent(t('mailSubject'));

  return (
    <div className="flex items-center justify-center min-h-screen px-4">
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
          <CardTitle className="text-2xl font-bold text-center">{t('title')}</CardTitle>
          <CardDescription className="text-center text-base">{t('description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button asChild className="w-full" size="lg">
            <a href={`mailto:${CONTACT_EMAIL}?subject=${subject}`}>
              <Mail className="mr-2 h-4 w-4" aria-hidden="true" />
              {t('emailButton')}
            </a>
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            {t('emailLine')}{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-primary hover:underline">
              {CONTACT_EMAIL}
            </a>
          </p>
          <p className="text-center text-sm text-muted-foreground">{t('invitedHint')}</p>
          <div className="text-center text-sm">
            <Link href="/login" className="font-medium text-primary hover:underline">
              {t('backToLogin')}
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
