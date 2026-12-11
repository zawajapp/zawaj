import { getTranslations, setRequestLocale } from 'next-intl/server';
import { LangSwitch } from '@/components/LangSwitch';
import { LogoMark } from '@/components/Logo';
import { MemberNav, type MemberNavLabels } from '@/components/member/MemberNav';
import { RefreshOnReturn } from '@/components/member/RefreshOnReturn';
import { WatermarkProvider } from '@/components/WatermarkLabel';
import { SettingsProvider } from '@/components/SettingsContext';
import { DEFAULT_SETTINGS, type PublicSettings } from '@/lib/settings/limits';
import { watermarkLabel } from '@/lib/photos/label';
import { viewerCode } from '@/lib/photos/watermark';
import { createServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Member area frame: top bar with language, bottom menu on phones, side menu on larger screens. */
export default async function MemberLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('member.nav');
  const labels: MemberNavLabels = {
    home: t('home'), profile: t('profile'), discover: t('discover'), requests: t('requests'), messages: t('messages'), settings: t('settings'), soon: t('soon'),
  };
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [{ data: pendingCount }, { data: unreadCount }, , { data: profile }, { data: account }, { data: rules }] = await Promise.all([
    supabase.rpc('pending_received_count'),
    supabase.rpc('unread_count'),
    supabase.rpc('touch_seen'),
    supabase.from('profiles').select('display_name').eq('user_id', user?.id ?? '').maybeSingle(),
    supabase.from('accounts').select('first_name').eq('id', user?.id ?? '').maybeSingle(),
    supabase.rpc('public_settings'),
  ]);
  const label = watermarkLabel((profile?.display_name as string | null) ?? (account?.first_name as string | null) ?? null, viewerCode(user?.id ?? ''));
  const pending = typeof pendingCount === 'number' ? pendingCount : 0;
  const unread = typeof unreadCount === 'number' ? unreadCount : 0;
  return (
    <WatermarkProvider label={label}>
    <SettingsProvider settings={{ ...DEFAULT_SETTINGS, ...((rules as Partial<PublicSettings> | null) ?? {}) }}>
    <div className="min-h-dvh bg-plaster md:grid md:grid-cols-[16rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 bg-ink px-4 py-6 md:flex">
        <div className="flex items-center gap-3 px-2">
          <LogoMark className="h-9 w-10" animate={false} />
          <span className="font-display text-2xl text-plaster">Zawaj</span>
        </div>
        <MemberNav labels={labels} variant="side" pending={pending} unread={unread} />
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-mist/70 bg-plaster/90 px-4 backdrop-blur md:justify-end md:px-10">
          <div className="flex items-center gap-2 md:hidden">
            <LogoMark className="h-7 w-8" animate={false} />
            <span className="font-display text-xl text-ink">Zawaj</span>
          </div>
          <LangSwitch compact />
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-28 pt-6 md:px-10 md:pb-12 md:pt-10">{children}</main>
      </div>
      <MemberNav labels={labels} variant="bottom" pending={pending} unread={unread} />
      <RefreshOnReturn />
    </div>
    </SettingsProvider>
    </WatermarkProvider>
  );
}
