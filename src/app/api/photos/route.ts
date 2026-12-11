import { randomUUID } from 'node:crypto';
import { createServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { MAX_UPLOAD_BYTES, processUpload } from '@/lib/photos/process';
import { parseUploadError } from '@/lib/photos/errors';

export const runtime = 'nodejs';

const fail = (error: string, status = 400) => Response.json({ error }, { status });

/** Adds one photo to the signed-in member's album. */
export async function POST(request: Request) {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail('auth', 401);

  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return fail('format');
  if (file.size > MAX_UPLOAD_BYTES) return fail('size');

  let processed: Awaited<ReturnType<typeof processUpload>>;
  try {
    processed = await processUpload(Buffer.from(await file.arrayBuffer()));
  } catch (e) {
    return fail(parseUploadError(e));
  }

  const path = `${user.id}/${randomUUID()}.webp`;
  const admin = createAdminClient();
  const { error: uploadError } = await admin.storage.from('photos').upload(path, processed.data, {
    contentType: 'image/webp',
    upsert: false,
  });
  if (uploadError) return fail('generic', 500);

  // The row is written with the member's own session, so the database checks the account and the limit.
  const { data: existing } = await supabase.from('photos').select('position').eq('user_id', user.id).order('position', { ascending: false }).limit(1);
  const position = (existing?.[0]?.position ?? 0) + 1;
  const { data: row, error } = await supabase
    .from('photos')
    .insert({ user_id: user.id, storage_path: path, position, is_main: position === 1 })
    .select('id')
    .single();
  if (error || !row) {
    await admin.storage.from('photos').remove([path]);
    return fail(parseUploadError(error), error ? 400 : 500);
  }
  return Response.json({ id: row.id }, { status: 201 });
}
