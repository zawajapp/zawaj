'use server';
import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';

export type CloseResult = { ok: true } | { ok: false; error: 'note_required' | 'forbidden' | 'generic' };

export async function closeReport(report: string, note: string): Promise<CloseResult> {
  const supabase = await createServerClient();
  const { error } = await supabase.rpc('close_report', { report, p_note: note });
  if (error) {
    if (error.message.includes('note_required')) return { ok: false, error: 'note_required' };
    if (/forbidden|42501/.test(error.message)) return { ok: false, error: 'forbidden' };
    return { ok: false, error: 'generic' };
  }
  revalidatePath('/[locale]/admin', 'layout');
  return { ok: true };
}
