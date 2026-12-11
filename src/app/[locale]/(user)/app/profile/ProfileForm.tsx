'use client';
import { useActionState } from 'react';
import { useTranslations } from 'next-intl';
import { Lock } from 'lucide-react';
import { Notice } from '@/components/form';
import { MARITAL, MIN_PHOTOS, PRACTICE, YES_NO_MAYBE } from '@/lib/profile/schema';
import type { MyProfile } from '@/lib/profile/load';
import { saveProfile, type ProfileState } from './profile-actions';

const input =
  'mt-1.5 block w-full rounded-xl border border-mist bg-plaster/60 px-4 py-3 text-base text-ink focus:border-ink focus:bg-surface focus:outline-none disabled:opacity-60 aria-[invalid=true]:border-henna';

function Label({ text, optional, children }: { text: string; optional?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-ink">
        {text}
        {optional && <span className="ms-1.5 font-normal text-ink-soft">({optional})</span>}
      </span>
      {children}
    </label>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-mist bg-surface p-5 md:p-6">
      <h2 className="font-display text-xl text-ink">{title}</h2>
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

type Props = {
  whatsapp: string;
  profile: MyProfile | null;
  realName: string;
  photoCount: number;
  photos: React.ReactNode;
};

export function ProfileForm({ profile, realName, photoCount, photos, whatsapp }: Props) {
  const t = useTranslations('member.profile');
  const [state, action, pending] = useActionState<ProfileState, FormData>(saveProfile, {});
  const locked = !!profile?.approved_once;
  const bad = (f: string) => (state.fields?.includes(f) ? true : undefined);
  const opt = t('optional');
  const choose = <option value="">{t('choose')}</option>;
  const needsConsent = !profile?.consent_at;
  const canSubmit = photoCount >= MIN_PHOTOS && profile?.review_status !== 'in_review';

  return (
    <form action={action} className="space-y-5">
      <Section title={t('sections.you')}>
        <Label text={t('displayName')}>
          <input name="displayName" defaultValue={profile?.display_name ?? ''} required minLength={2} maxLength={30} className={input} aria-invalid={bad('displayName')} />
          <span className="mt-1 block text-xs text-ink-soft">{t('displayNameHint')}</span>
        </Label>

        <div className="rounded-2xl bg-plaster/70 p-4">
          <p className="text-sm text-ink-soft">{t('realName')}</p>
          <p className="mt-0.5 font-medium text-ink">{realName}</p>
          <label className="mt-3 flex min-h-11 items-start gap-3">
            <input type="checkbox" name="showRealName" defaultChecked={profile?.show_real_name} className="mt-1 h-5 w-5 shrink-0 accent-[#12352F]" />
            <span className="text-sm text-ink">
              {t('showRealName')}
              <span className="block text-xs text-ink-soft">{t('showRealNameHint')}</span>
            </span>
          </label>
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-ink">{t('sex')}</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {(['female', 'male'] as const).map((s) => (
              <label key={s} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-mist bg-plaster/60 px-3 text-ink has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-plaster has-[:disabled]:opacity-60">
                <input type="radio" name="sex" value={s} defaultChecked={profile?.sex === s} disabled={locked} required className="sr-only" />
                {t(`sexOptions.${s}`)}
              </label>
            ))}
          </div>
        </fieldset>

        <Label text={t('birthDate')}>
          <input type="date" name="birthDate" defaultValue={profile?.birth_date ?? ''} disabled={locked} required className={input} aria-invalid={bad('birthDate')} dir="ltr" />
          <span className="mt-1 block text-xs text-ink-soft">{t('birthHint')}</span>
        </Label>
        {locked && (
          <p className="flex items-center gap-2 text-xs text-ink-soft">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            {t('locked')}
          </p>
        )}
      </Section>

      <Section title={t('sections.family')}>
        <Label text={t('maritalPast')} optional={opt}>
          <select name="maritalPast" defaultValue={profile?.marital_past ?? ''} className={input}>
            {choose}
            {MARITAL.map((v) => <option key={v} value={v}>{t(`maritalOptions.${v}`)}</option>)}
          </select>
        </Label>
        <div className="grid gap-5 sm:grid-cols-2">
          <Label text={t('childrenCount')} optional={opt}>
            <input type="number" inputMode="numeric" min={0} max={20} name="childrenCount" defaultValue={profile?.children_count ?? ''} className={input} aria-invalid={bad('childrenCount')} />
          </Label>
          <Label text={t('wantsChildren')} optional={opt}>
            <select name="wantsChildren" defaultValue={profile?.wants_children ?? ''} className={input}>
              {choose}
              {YES_NO_MAYBE.map((v) => <option key={v} value={v}>{t(`yesNoMaybe.${v}`)}</option>)}
            </select>
          </Label>
        </div>
      </Section>

      <Section title={t('sections.life')}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Label text={t('practice')} optional={opt}>
            <select name="practice" defaultValue={profile?.practice ?? ''} className={input}>
              {choose}
              {PRACTICE.map((v) => <option key={v} value={v}>{t(`practiceOptions.${v}`)}</option>)}
            </select>
          </Label>
          <Label text={t('willingToMove')} optional={opt}>
            <select name="willingToMove" defaultValue={profile?.willing_to_move ?? ''} className={input}>
              {choose}
              {YES_NO_MAYBE.map((v) => <option key={v} value={v}>{t(`yesNoMaybe.${v}`)}</option>)}
            </select>
          </Label>
        </div>
        <Label text={t('job')} optional={opt}>
          <input name="job" maxLength={60} defaultValue={profile?.job ?? ''} className={input} aria-invalid={bad('job')} />
        </Label>
        <Label text={t('about')} optional={opt}>
          <textarea name="about" maxLength={500} rows={5} defaultValue={profile?.about ?? ''} className={`${input} resize-y`} aria-invalid={bad('about')} />
          <span className="mt-1 block text-xs text-ink-soft">{t('aboutHint')}</span>
        </Label>
      </Section>

      <Section title={t('sections.contact')}>
        <Label text={t('whatsapp')} optional={opt}>
          <input name="whatsapp" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" defaultValue={whatsapp} placeholder="+212 6…" className={`${input} text-start`} aria-invalid={bad('whatsapp')} />
          <span className="mt-1 block text-xs text-ink-soft">{t('whatsappHint')}</span>
        </Label>
      </Section>

      <Section title={t('sections.photos')}>{photos}</Section>

      {needsConsent && (
        <Section title={t('consentTitle')}>
          <label className="flex items-start gap-3 text-sm leading-relaxed text-ink">
            <input type="checkbox" name="consent" className="mt-0.5 h-5 w-5 shrink-0 accent-[#12352F]" />
            {t('consent')}
          </label>
        </Section>
      )}

      {state.error && <Notice tone="error">{t(`errors.${state.error}`)}</Notice>}
      {state.ok && <Notice>{t(state.ok)}</Notice>}

      {/* Only the two buttons stay pinned above the menu, so the form keeps most of the screen. */}
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 -mx-1 rounded-2xl border border-mist bg-surface/95 p-2 shadow-[0_-6px_24px_rgba(18,53,47,0.08)] backdrop-blur md:bottom-4">
        <div className="grid grid-cols-2 gap-2">
          <button name="intent" value="save" disabled={pending} className="min-h-11 rounded-full border border-ink/25 px-3 text-sm font-medium text-ink hover:border-ink disabled:opacity-60">
            {t('save')}
          </button>
          <button name="intent" value="submit" disabled={pending || !canSubmit} className="min-h-11 rounded-full bg-ink px-3 text-sm font-medium leading-tight text-plaster hover:bg-[#0c2622] disabled:opacity-40">
            {t('submit')}
          </button>
        </div>
        {photoCount < MIN_PHOTOS && <p className="pt-1.5 text-center text-xs text-ink-soft">{t('photosCount', { count: photoCount })}</p>}
      </div>
    </form>
  );
}
