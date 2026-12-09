import { timingSafeEqual } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

function authorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Daily (vercel.json): deletes sign-ups that were never activated within 30 days. */
export async function GET(request: Request) {
  if (!authorized(request.headers.get('authorization'))) {
    return new Response('Unauthorized', { status: 401 });
  }
  const admin = createAdminClient();
  const { data, error } = await admin.rpc('stale_pending_accounts');
  if (error) return Response.json({ error: 'query_failed' }, { status: 500 });
  let deleted = 0;
  // PostgREST returns a set of scalars as plain values; accept the object shape too.
  const ids = ((data ?? []) as unknown[]).map((r) => (typeof r === 'string' ? r : (r as Record<string, string>).stale_pending_accounts));
  for (const id of ids) {
    const { error: delError } = await admin.auth.admin.deleteUser(id);
    if (!delError) deleted++;
  }
  return Response.json({ deleted });
}
