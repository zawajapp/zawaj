'use client';
import { useRef, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, ShieldCheck, Star, Trash2 } from 'lucide-react';
import { ProtectedImage } from '@/components/ProtectedImage';
import { MAX_PHOTOS } from '@/lib/profile/schema';
import { deletePhoto, reorderPhotos, setMainPhoto } from './photo-actions';
import type { MyPhoto } from '@/lib/profile/load';

/** Shrinks the picture in the browser (max 1600 px, JPEG) so uploads stay small; the server re-encodes it anyway. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', 0.9));
}

const iconBtn =
  'grid h-10 w-10 place-items-center rounded-full bg-black/55 text-white backdrop-blur transition hover:bg-black/75 disabled:opacity-40';

export function PhotoManager({ photos }: { photos: MyPhoto[] }) {
  const t = useTranslations('member.photos');
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const room = MAX_PHOTOS - photos.length;
    const list = [...files].slice(0, Math.max(0, room));
    if (files.length > room) setError(t('errors.too_many'));
    setUploading(list.length);
    for (const file of list) {
      try {
        const body = new FormData();
        body.append('file', await shrink(file), 'photo.jpg');
        const res = await fetch('/api/photos', { method: 'POST', body });
        if (!res.ok) {
          const { error: code } = await res.json().catch(() => ({ error: 'generic' }));
          setError(t(`errors.${['format', 'size', 'too_many'].includes(code) ? code : 'generic'}`));
        }
      } catch {
        setError(t('errors.format'));
      }
      setUploading((n) => n - 1);
    }
    if (input.current) input.current.value = '';
    router.refresh();
  }

  const move = (index: number, by: -1 | 1) => {
    const ids = photos.map((p) => p.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + by, 0, moved);
    start(async () => {
      await reorderPhotos(ids);
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-ink-soft">{t('lead')}</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((p, i) => (
          <li key={p.id} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-mist">
            <ProtectedImage own src={`/api/photo/${p.id}`} alt="" className="h-full w-full" />
            {p.is_main && (
              <span className="absolute start-2 top-2 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-saffron px-2 py-1 text-[0.7rem] font-medium text-ink">
                <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                {t('main')}
              </span>
            )}
            <div className="absolute inset-x-2 bottom-2 flex justify-between gap-1">
              <div className="flex gap-1">
                <button type="button" className={iconBtn} disabled={pending || i === 0} onClick={() => move(i, -1)} aria-label={t('moveBefore')}>
                  <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                </button>
                <button type="button" className={iconBtn} disabled={pending || i === photos.length - 1} onClick={() => move(i, 1)} aria-label={t('moveAfter')}>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                </button>
              </div>
              <div className="flex gap-1">
                {!p.is_main && (
                  <button type="button" className={iconBtn} disabled={pending} aria-label={t('makeMain')}
                    onClick={() => start(async () => { await setMainPhoto(p.id); router.refresh(); })}>
                    <Star className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                <button type="button" className={iconBtn} disabled={pending} aria-label={t('delete')}
                  onClick={() => confirm(t('deleteConfirm')) && start(async () => { await deletePhoto(p.id); router.refresh(); })}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </li>
        ))}
        {Array.from({ length: uploading }).map((_, i) => (
          <li key={`up-${i}`} className="grid aspect-[3/4] place-items-center rounded-2xl border-2 border-dashed border-mist text-ink-soft">
            <span className="flex flex-col items-center gap-2 text-sm">
              <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
              {t('uploading')}
            </span>
          </li>
        ))}
        {photos.length + uploading < MAX_PHOTOS && (
          <li>
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={uploading > 0}
              className="grid aspect-[3/4] w-full place-items-center rounded-2xl border-2 border-dashed border-ink/25 text-ink transition-colors hover:border-ink hover:bg-surface disabled:opacity-50"
            >
              <span className="flex flex-col items-center gap-2 px-3 text-center text-sm font-medium">
                <ImagePlus className="h-7 w-7 text-saffron" aria-hidden="true" />
                {t('add')}
              </span>
            </button>
          </li>
        )}
      </ul>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => upload(e.target.files)} />
      {error && <p role="alert" className="rounded-xl bg-henna/10 px-4 py-3 text-sm text-henna">{error}</p>}
      <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-soft">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink" aria-hidden="true" />
        {t('protected')}
      </p>
    </div>
  );
}
