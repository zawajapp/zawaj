// Turns database error messages into codes the screens translate. Longer codes first:
// 'you_dating' contains 'dating', 'ended_wait' contains 'wait'.

export type IntroError =
  | 'message_length' | 'message_contact' | 'already_open' | 'they_asked_you' | 'wait'
  | 'too_many_pending' | 'forbidden' | 'not_pending' | 'ended_wait' | 'you_dating' | 'dating' | 'unavailable' | 'generic';
export type IntroResult = { ok: true } | { ok: false; error: IntroError };

const INTRO_CODES: IntroError[] = [
  'message_length', 'message_contact', 'already_open', 'they_asked_you', 'ended_wait', 'wait', 'too_many_pending', 'not_pending',
  'you_dating', 'dating', 'unavailable',
];

export function introFail(m: string): IntroResult {
  const code = INTRO_CODES.find((c) => m.includes(c));
  if (code) return { ok: false, error: code };
  if (/forbidden|not_found|42501/.test(m)) return { ok: false, error: 'forbidden' };
  return { ok: false, error: 'generic' };
}

export type ChatError =
  | 'message_length' | 'message_contact' | 'slow_down' | 'closed' | 'no_whatsapp' | 'already_shared'
  | 'reason' | 'note_length' | 'too_many_messages' | 'already_dating' | 'forbidden' | 'generic';
export type ChatResult = { ok: true } | { ok: false; error: ChatError };

const CHAT_CODES: ChatError[] = [
  'message_length', 'message_contact', 'slow_down', 'closed', 'no_whatsapp', 'already_shared', 'reason', 'note_length', 'too_many_messages',
  'already_dating',
];

export function chatFail(m: string): ChatResult {
  const code = CHAT_CODES.find((c) => m.includes(c));
  if (code) return { ok: false, error: code };
  if (/forbidden|42501/.test(m)) return { ok: false, error: 'forbidden' };
  return { ok: false, error: 'generic' };
}
