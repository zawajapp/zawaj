import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Eye } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { loadMe } from '@/lib/profile/load';
import { ProfileForm } from './ProfileForm';
import { PhotoManager } from './PhotoManager';

const CHIP = {
  draft: 'bg-mist text-ink',
  in_review: 'bg-saffron/20 text-ink',
  approved: 'bg-ink text-plaster',
  returned: 'bg-henna/10 text-henna',
} as const;

export default async function ProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('member.profile');
  const me = await loadMe();
  if (!me) return null;
  const status = me.profile?.review_status ?? 'draft';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl text-ink md:text-4xl">{t('title')}</h1>
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${CHIP[status]}`}>{t(`status.${status}`)}</span>
      </div>
      <p className="text-sm leading-relaxed text-ink-soft">{t('lead')}</p>
      {status === 'returned' && me.profile?.review_note && (
        <div className="rounded-2xl border border-henna/30 bg-henna/5 px-4 py-3">
          <p className="text-sm font-medium text-henna">{t('returnedNote')}</p>
          <p className="mt-1 text-ink">{me.profile.review_note}</p>
        </div>
      )}
      {me.profile && (
        <Link href="/app/profile/preview" className="flex min-h-11 items-center gap-2 text-sm text-ink underline underline-offset-4">
          <Eye className="h-4 w-4" aria-hidden="true" />
          {t('preview')}
        </Link>
      )}
      <ProfileForm
        profile={me.profile}
        realName={`${me.firstName} ${me.lastName}`.trim()}
        photoCount={me.photos.length}
        photos={<PhotoManager photos={me.photos} />}
      />
    </div>
  );
}
