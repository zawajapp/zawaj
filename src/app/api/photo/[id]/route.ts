import sharp from 'sharp';
import { createServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { embedWatermark, viewerCode } from '@/lib/photos/watermark';

export const runtime = 'nodejs';

const notFound = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Serves one photo to someone allowed to see it, with the viewer's invisible mark.
 * Anyone else gets 404, so nobody can tell whether a photo exists.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return notFound();
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return notFound();
  const { data: allowed } = await supabase.rpc('can_view_photo', { photo: id });
  if (allowed !== true) return notFound();

  const admin = createAdminClient();
  const { data: row } = await admin.from('photos').select('storage_path').eq('id', id).maybeSingle();
  if (!row) return notFound();
  const { data: file } = await admin.storage.from('photos').download(row.storage_path);
  if (!file) return notFound();

  // Shown at 1080 px at most: plenty for a phone, and keeps the lossless marked copy light.
  const shown = await sharp(Buffer.from(await file.arrayBuffer()))
    .resize(1080, 1080, { fit: 'inside', withoutEnlargement: true })
    .toBuffer();
  const marked = await embedWatermark(shown, viewerCode(user.id));
  return new Response(new Uint8Array(marked), {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'no-store, private, max-age=0',
      'Content-Disposition': 'inline',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
