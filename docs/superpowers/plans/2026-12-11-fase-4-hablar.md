# Zawaj Fase 4 — Hablar · Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (chosen: Native). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Members with mutual interest can chat (encrypted at rest, unreadable by staff), share WhatsApp when both agree, end the conversation, and report someone with the messages they choose. Staff handle reports.

**Architecture:**
- Migration `0013` adds four tables: `app_settings`, `messages` (bytea ciphertext), `contact_shares` and `reports`. It also adds the intro status `ended` and the security-definer functions listed below.
- The cipher key comes from `chat_key()`. It reads the Supabase Vault secret `chat_key`, or `current_setting('zawaj.chat_key_test')` when Vault is absent (PGlite).
- Next.js pages poll every 5 s.

**Spec:** `docs/superpowers/specs/2026-12-11-fase-4-hablar-design.md`

## Global Constraints
- Every phase 2/3 constraint still applies:
  - no health words;
  - 3 languages;
  - 360 px, 44 px targets, inputs ≥16 px;
  - security in SQL;
  - revoke/grant pattern;
  - commit trailer.
- Messages: 1–1000 characters after trimming any whitespace. Refused when `contact_like`. Rate limit `app_settings.messages_per_minute` (30).
- End wait: `app_settings.end_wait_hours` (24).
- Report:
  - reason ∈ `inappropriate|fake|harassment|money|other`;
  - note ≤ 500 characters;
  - ≤ 20 attached messages, all from that conversation.
- Staff never get a function that returns messages, except the snapshot stored inside a report.

## Review Focus
1. A third member, a staff member, or a participant after the conversation ended calls `get_messages`/`send_message` → forbidden. Covered in Task 1.
2. The other person's WhatsApp is returned only when both have shared and the conversation is open. Covered in Task 1.
3. A report attaching message ids from another conversation or written by someone else → refused, or only own-conversation messages are kept. Covered in Task 1.
4. A CoAdmin of another city, or one without `view_reports`, can't list or close the report. Covered in Task 1.
5. The ciphertext stored in `messages` is not the plain text, and `messages` can't be selected by authenticated users. Covered in Task 1.

---

### Task 1: Database
**Files:** Create `supabase/migrations/0013_hablar.sql`. Test: `tests/db/hablar.test.ts`.

**Produces:**
- `app_settings(key text pk, value jsonb)`, seeded with `end_wait_hours=24` and `messages_per_minute=30`. RLS on, no grants. Plus `setting_int(key) returns int`.
- `alter type intro_status add value 'ended'`. `intros` gains `ended_by uuid`.
- `send_intro` is updated: refuse `wait` if an intro between the pair ended less than `end_wait_hours` ago.
- `chat_key() returns text`: security definer, not executable by anyone but the owner.
- `messages(id uuid pk, intro_id → intros, sender_id → accounts, body bytea not null, created_at)`.
- `chat_reads(intro_id, user_id, last_read_at, pk(intro_id,user_id))`.
- `contact_shares(intro_id, user_id, created_at, pk(intro_id,user_id))`.
- `reports(id, reporter_id, reported_id, intro_id null, reason text check, note text, snapshot jsonb, status text 'open'|'closed', closed_by, closed_note, created_at, closed_at)`.
- All new tables: RLS on, `revoke all from anon, authenticated`.
- Functions:
  - `is_open_chat(intro uuid, me uuid) returns boolean`: status `accepted`, caller is a participant, and both are visible members.
  - `my_conversations() returns table(intro_id, other_id, other_name, other_main_photo, other_visible, status, last_body text, last_at, unread boolean)`. It covers accepted and ended intros where the caller participates. `last_body` is decrypted and cut to 80 characters; name and photo are null when the other person is not visible.
  - `get_messages(intro uuid, p_after timestamptz) returns table(id, mine boolean, body text, created_at)`. Participant only; it works on an ended conversation too, read-only. It updates `chat_reads`.
  - `send_message(intro uuid, body text) returns uuid`. Possible errors: `forbidden`, `closed`, `message_length`, `message_contact`, `slow_down`.
  - `share_contact(intro uuid, on_ boolean) returns void`.
    - On: `no_whatsapp` if the caller has no number.
    - Off: `already_shared` once both have shared.
  - `conversation_state(intro uuid) returns jsonb`. Keys: `other_id`, `other_name`, `status`, `open`, `i_shared`, `they_shared`, `my_whatsapp_set`, and `other_whatsapp` (only when both shared and open).
  - `end_conversation(intro uuid) returns void`: sets the status to `ended` and `ended_by`. Participant only.
  - `report_member(target uuid, intro uuid, reason text, note text, message_ids uuid[]) returns uuid`.
    - Possible errors: `forbidden`, `reason`, `note_length`, `too_many_messages`.
    - The snapshot keeps only the selected messages from that intro: `[{at, from: 'reporter'|'reported', body}]`.
  - `staff_list_reports(p_status text) returns table(id, reported_id, reported_first, reported_last, reported_city, reason, note, snapshot, status, created_at, reporter_city)`. Requires `view_reports` and `in_my_scope(reported_id)`.
  - `close_report(id uuid, note text) returns void`: same permission. Note of 3 characters or more. Logged as `close_report`.
  - `unread_count() returns int`.
- `can_view_photo` and `is_mutual` are unchanged: `ended` is not `accepted`, so the album closes automatically.
- Live only: the migration creates the Vault secret `chat_key` if it is missing, guarded by `if exists schema vault`. Tests set `zawaj.chat_key_test` in the harness.

- [ ] **Step 1: Write failing tests**, covering Review Focus 1–5, plus:
  - round-trip of plain text;
  - contact refused;
  - 31st message within one minute → `slow_down` (with the setting lowered to 3 for the test);
  - ending the conversation closes the album and blocks a new intro for 24 h, and it is OK after moving `answered_at` back;
  - unread count;
  - the conversation list.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Full suite green. **Step 5:** Commit.

### Task 2: Member screens
**Files:**
- `src/app/[locale]/(user)/app/messages/page.tsx`
- `messages/[id]/page.tsx` + `Conversation.tsx` (client, polling)
- `chat-actions.ts`
- `ReportSheet.tsx`
- Nav: enable Messages with an unread badge.
- Member page: «Écrire» and «Signaler».
- Messages: namespaces `member.chat`, `member.report`.

- [ ] **Step 1:** Build per spec §4. The composer uses `containsContact` before sending. `dir="auto"` on bubbles.
- [ ] **Step 2:** Run `tsc`, `vitest` and `build` → green. **Step 3:** Commit.

### Task 3: Staff «Signalements»
**Files:** `src/app/[locale]/(staff)/admin/(panel)/reports/page.tsx`, `CloseReport.tsx`, `actions.ts`; nav item (permission `view_reports`, with count); audit labels; messages.
- [ ] Build, check, commit.

### Task 4: Ship
- [ ] Mobile check at 360 px in FR/AR with the preview mock.
- [ ] Final review by a fresh reviewer, then fixes.
- [ ] With the user's confirmation: apply `0013`, create the Vault secret, run advisors, push, wait for READY, sync to `H:\Zawaj App`.
