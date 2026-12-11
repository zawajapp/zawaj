import type { PublicSettings } from './limits';

/** Waits of 48 hours or more that are whole days read better as days. */
export function waitParts(hours: number): { unit: 'hours' | 'days'; n: number } {
  return hours >= 48 && hours % 24 === 0 ? { unit: 'days', n: hours / 24 } : { unit: 'hours', n: hours };
}

/** Values the rule texts need: {days}, {count}, and {unit}/{n} for the wait after a conversation ends. */
export function ruleParams(s: PublicSettings) {
  const wait = waitParts(s.end_wait_hours);
  return { days: s.declined_wait_days, count: s.max_pending, unit: wait.unit, n: wait.n };
}
