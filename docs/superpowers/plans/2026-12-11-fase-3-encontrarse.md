# Zawaj Fase 3 — Encontrarse · Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (chosen: Native). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Verified members browse opposite-sex approved profiles, send an introduction request with a message, and on acceptance see each other's full album. The WhatsApp number is stored, hidden.

**Architecture:**
- One migration adds `member_contacts` (owner-only) and `intros` (no direct access).
- Security-definer functions handle discovery, reading a member, sending/answering/withdrawing an introduction, listing them, and counting pending ones.
- `can_view_photo` is replaced with the wider rule.
- Next.js pages call these functions with the member's own session.

**Tech Stack:** As in phase 2 (Next.js 16, Supabase, Vitest + PGlite, next-intl, Tailwind v4).

**Spec:** `docs/superpowers/specs/2026-12-11-fase-3-encontrarse-design.md`

## Global Constraints

- All the Global Constraints of the phase 2 plan still apply:
  - no health words;
  - 3 languages;
  - 360 px, 44 px targets, inputs ≥16 px;
  - security in SQL;
  - grants pattern;
  - commit trailer.
- The migration is `0012`. Apply it live only after the tests pass and the user confirms.
- Intro message: 20–300 characters. It is refused when it contains:
  - a phone number: a run of ≥6 digits once spaces, dots, dashes, slashes and parentheses are removed;
  - `http`, `www.`, `@`;
  - a domain-like `\w+\.(com|ma|net|org|fr|me|io|ly|co)\b`.
- Limits:
  - 5 pending sent intros;
  - one open intro per pair, in either direction;
  - 30 days after a decline, from the same sender to the same receiver.
- WhatsApp: `^\+?[0-9]{8,15}$` after removing spaces, dots, dashes and parentheses. Optional for now.
- Discovery page size: 20, newest `reviewed_at` first, cursor = the last `reviewed_at`.

## Review Focus

1. A member who is pending, deactivated, banned, or approved but of the same sex calls `get_member`/`discover_members`/`send_intro` directly → nothing returned / `forbidden`. Covered in Task 1.
2. A non-main photo of a non-mutual member requested via `/api/photo/<id>` → 404. A main photo of someone who is no longer approved → 404. Covered in Task 1.
3. A message that hides a phone as `06 12 34 56 78`, `0 6 1 2 3 4 5 6`, `+212-6...` or `wa.me/...` is refused. A normal sentence with a year (`né en 1990`) or an age is accepted. Covered in Task 2 (JS) and Task 1 (SQL mirror).
4. Answering an intro that isn't addressed to you, or answering twice → `forbidden` / `not_pending`. Covered in Task 1.
5. Staff of any role can't read intros or WhatsApp numbers, and `staff_get_profile` never includes the WhatsApp number. Covered in Task 1.

---

### Task 1: Database — discovery, introductions, contact

**Files:**
- Create: `supabase/migrations/0012_encontrarse.sql`
- Test: `tests/db/encontrarse.test.ts`

**Interfaces (Produces):**
- `member_contacts(user_id uuid pk → accounts on delete cascade, whatsapp text check (whatsapp ~ '^\+?[0-9]{8,15}$'), updated_at)`, with RLS owner select/insert/update/delete only and no grants to anon.
- `intro_status` enum `'pending','accepted','declined','withdrawn'`.
- `intros(id uuid pk, from_id, to_id → accounts on delete cascade, message text not null, status intro_status default 'pending', created_at, answered_at)`.
  - Unique index on `(least(from_id,to_id), greatest(from_id,to_id)) where status in ('pending','accepted')`.
  - RLS enabled, no policies.
  - `revoke all from anon, authenticated`.
- `public.is_visible_member(uid uuid) returns boolean`: account active with role user, and the profile is approved.
- `public.contact_like(t text) returns boolean`: true when the text matches the refused patterns in the Global Constraints.
- `public.is_mutual(a uuid, b uuid) returns boolean`: an accepted intro exists between them in either direction.
- `discover_members(p_min_age int, p_max_age int, p_city uuid, p_before timestamptz) returns table(user_id uuid, name text, age int, city_id uuid, main_photo uuid, reviewed_at timestamptz)`.
  - The caller must be visible (otherwise `forbidden`). Targets must be visible, of the opposite sex and not the caller. Filters are applied when not null. Results are ordered by `reviewed_at desc`, limit 20.
  - `name` is `first_name||' '||last_name` when `show_real_name`, else `display_name`.
- `get_member(target uuid) returns jsonb`. The keys are:
  - `user_id`, `name`, `age`, `city_id`;
  - `marital_past`, `children_count`, `wants_children`, `willing_to_move`, `practice`, `job`, `about`;
  - `photos`: the main photo only, or every photo id in order when mutual;
  - `relation`: one of `none|sent|received|mutual|declined_wait`;
  - `intro_id`: the pending one, if any.
  - Same visibility rules as discovery; otherwise `not_found`.
- `send_intro(target uuid, message text) returns uuid`. Possible errors:
  - `forbidden` (visibility or sex);
  - `message_length`;
  - `message_contact`;
  - `already_open`;
  - `they_asked_you`;
  - `wait`;
  - `too_many_pending`.
- `answer_intro(intro uuid, accept boolean) returns void`. Only the receiver, only while pending. Errors: `forbidden`, `not_pending`.
- `withdraw_intro(intro uuid) returns void`. Only the sender, only while pending.
- `my_intros() returns table(id uuid, direction text, status intro_status, message text, created_at timestamptz, other_id uuid, other_name text, other_age int, other_city uuid, other_main_photo uuid, other_visible boolean)`. It returns the caller's intros except withdrawn ones; declined intros the caller sent come back with `message` null.
- `pending_received_count() returns int`.
- `can_view_photo(photo uuid)` is replaced: the owner, OR staff with `review_photos` in scope, OR (the viewer and the owner are visible, of opposite sex, AND (the photo is main OR they are mutual)).

- [ ] **Step 1: Write failing tests.** Set up users:
  - `f1`, `f2`: approved women in Nador;
  - `m1`: approved man in Rabat;
  - `m2`: approved man in Nador;
  - `mPending`: active man with a draft profile;
  - `mOff`: approved man, then deactivated;
  - coadmin `ca` of Nador.

  Each approved profile has 5 photos. Tests:
  - discovery shows the opposite sex across cities, newest first; excludes self, same sex, draft, deactivated; filters by age and city; 20-row cursor;
  - a pending, unapproved or deactivated caller gets `forbidden`;
  - `get_member` hides the album until mutual, shows `relation` correctly in each state, and returns `not_found` for the same sex or a not-visible member;
  - real name shown only with `show_real_name`;
  - `send_intro`:
    - accepts a normal message (`Bonjour, je suis né en 1990 et je cherche une personne sérieuse.`);
    - refuses `06 12 34 56 78`, `0.6.1.2.3.4.5.6`, `wa.me/212600000000`, `mon email x@y.ma`, `www.site.com`, and messages shorter than 20 characters;
    - returns `already_open` for a second intro, `they_asked_you` for the reverse direction, `wait` within 30 days after a decline (OK after shifting `answered_at` 31 days back), and `too_many_pending` for a 6th pending intro;
  - `answer_intro`: only the receiver; twice → `not_pending`; accept → mutual, and both see the full album via `get_member` and `can_view_photo`;
  - `withdraw_intro`: only the sender;
  - `can_view_photo`:
    - the main photo is visible to the opposite sex, but not to the same sex and not to a pending viewer;
    - a non-main photo is visible only when mutual;
    - after the owner is deactivated, the main photo is no longer visible;
  - `my_intros`: shows both directions; the sender sees no message after a decline;
  - `pending_received_count`;
  - `member_contacts`:
    - the owner can write a valid number and read it back;
    - an invalid number is refused;
    - another user reads nothing;
    - the coadmin reads nothing;
    - `staff_get_profile` has no `whatsapp` key;
  - staff can't select from `intros`.
- [ ] **Step 2:** `npx vitest run tests/db/encontrarse.test.ts` → FAIL.
- [ ] **Step 3: Write migration `0012_encontrarse.sql`** with everything above. Revoke/grant as in 0011, and recreate `can_view_photo` with `create or replace` (same signature).
- [ ] **Step 4:** `npx vitest run` → all green.
- [ ] **Step 5:** Commit `feat(db): discovery, introductions, hidden contact`.

### Task 2: Shared text rules

**Files:** Create `src/lib/intros/rules.ts`. Test: `tests/unit/intro-rules.test.ts`.

**Interfaces (Produces):**
- `containsContact(text: string): boolean`: same rules as SQL `contact_like`.
- `normalizeWhatsapp(v: string): string | null`: returns digits with an optional leading `+`, or null when invalid.
- `INTRO_MIN = 20`, `INTRO_MAX = 300`.

- [ ] **Step 1: Write failing tests**, using the same samples as Task 1 plus whatsapp: `+212 6 12-34-56-78` → `+212612345678`; `12345` → null.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: intro text and phone rules`.

### Task 3: Member screens

**Files:**
- Modify:
  - `src/components/member/MemberNav.tsx`: the 5 items in the spec, with a badge.
  - `src/app/[locale]/(user)/app/layout.tsx`: pending count.
  - `src/app/[locale]/(user)/app/page.tsx`: when approved, the CTA leads to Découvrir.
  - `ProfileForm.tsx` + `profile-actions.ts`: the WhatsApp field, saved to `member_contacts`.
  - `profile/page.tsx`: the Réglages link.
  - `src/messages/*.json`: namespace `member.discover`, `member.member`, `member.requests`, plus nav additions.
- Create:
  - `src/app/[locale]/(user)/app/discover/page.tsx` + `DiscoverFilters.tsx`;
  - `src/app/[locale]/(user)/app/members/[id]/page.tsx` + `IntroActions.tsx`;
  - `src/app/[locale]/(user)/app/requests/page.tsx` + `RequestActions.tsx`;
  - `src/app/[locale]/(user)/app/intro-actions.ts` (`sendIntro`, `answerIntro`, `withdrawIntro`, each returning `{ok}|{error}`).

- [ ] **Step 1:** Build the pages described in spec §4. Every piece of member-written text gets `dir="auto"`/`<bdi>`. Photos use `ProtectedImage`. The intro sheet validates with `containsContact` before sending and shows the same error the server would.
- [ ] **Step 2:** Run `npx tsc --noEmit`, `npx vitest run` and `npm run build` → green.
- [ ] **Step 3:** Commit `feat(member): discover, member page, requests`.

### Task 4: Ship

- [ ] **Step 1:** Mobile check at 360 px in French and Arabic with the local preview mock (uncommitted): Découvrir, a member in each relation state, Demandes. Fix what's wrong.
- [ ] **Step 2:** Final whole-branch review by a fresh reviewer. Fix Critical and Important findings with RED→GREEN tests.
- [ ] **Step 3:** With the user's confirmation, apply `0012` live and run `get_advisors`. Then push, wait for READY and sync `H:\Zawaj App`.
