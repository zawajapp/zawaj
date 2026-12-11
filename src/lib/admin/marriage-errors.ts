export type MarriageError = 'not_partner' | 'already_married' | 'not_married' | 'forbidden' | 'generic';
export type MarriageResult = { ok: true } | { ok: false; error: MarriageError };

/** Database errors of mark_married / unmark_married as codes the panel translates. */
export function marriageFail(m: string): MarriageResult {
  for (const code of ['not_partner', 'already_married', 'not_married'] as const) if (m.includes(code)) return { ok: false, error: code };
  if (/forbidden|permission|42501/i.test(m)) return { ok: false, error: 'forbidden' };
  return { ok: false, error: 'generic' };
}
