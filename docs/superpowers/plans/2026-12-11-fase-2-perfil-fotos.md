# Zawaj Fase 2 — Perfil y fotos · Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (chosen: Native). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A member with an active account creates a verified profile (data + 5–8 protected photos); the CoAdmin of their city reviews it and approves it or returns it with a note.

**Architecture:**
- Two new tables, `profiles` and `photos`, guarded by RLS and triggers. Review is done with security-definer functions, and real names live on `accounts`.
- Photo files sit in a private Storage bucket that only the service key touches.
- Two Next.js route handlers do the work: one uploads (re-encode with sharp, strip metadata), the other serves after a permission check (per-viewer invisible watermark, `no-store`).

**Tech Stack:**
- Next.js 16 App Router (read `node_modules/next/dist/docs/` for route handlers before writing them).
- Supabase (Postgres + Storage).
- sharp (new dependency).
- Vitest + PGlite.
- next-intl (ar/fr/en).
- Tailwind v4, lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-11-fase-2-perfil-fotos-design.md` (base: `2026-12-09-zawaj-design.md`)

## Global Constraints

- No health/HIV word or association name in any visible text, URL, file name or email (`tests/unit/forbidden-words.test.ts` must stay green).
- Every user-visible string exists in `src/messages/{ar,fr,en}.json`. Arabic renders RTL.
- Mobile first, 360 px: no horizontal scroll, touch targets ≥ 44 px, inputs ≥ 16 px text.
- Security checks live in SQL (RLS / security definer) or in the route handler before the service key is used. Never trust the client.
- New functions: `revoke execute … from public, anon` and grant only to `authenticated`, as in `0007_function_grants.sql`.
- Migrations start at `0010`. Each one is applied to live Supabase (`uyisugjvuugttvnynfam`) only after its tests pass.
- Real first and last name: required at sign-up for non-staff, 2–40 characters each.
- Display name: 2–30 characters. Job: max 60. About: max 500. Minimum age 18. Photos: 5 minimum to submit, 8 maximum.
- Accepted uploads: JPEG, PNG, WebP. Stored as WebP, max 1600 px on the long side, with no metadata.
- Commits end with the Co-Authored-By and Claude-Session lines. Work on `main`, fast-forward `fase-1`, push both.

## Review Focus

1. An upload that claims to be an image but isn't (renamed .exe, SVG, HEIC, 15 MB file) must be rejected cleanly (`400`, a message), not crash or be stored. Covered in Task 3.
2. A user calling the API directly must not be able to set `review_status = 'approved'`, change `sex`/`birth_date` after approval, or write someone else's profile. Covered in Task 2.
3. A CoAdmin of another city, or any plain user, requesting `/api/photo/<id>` of someone else gets `404` (not `403`, so existence isn't revealed). Covered in Tasks 2 and 4.
4. Deleting photos of an approved profile down to fewer than 5: allowed while editing, but the profile goes back to review and cannot be resubmitted until there are 5 again. Covered in Task 2.
5. Names with Arabic script, apostrophes, hyphens and double spaces are trimmed and accepted, and a name made only of spaces is rejected. Covered in Task 1.

---

### Task 1: Real names at sign-up

**Files:**
- Create: `supabase/migrations/0010_real_names.sql`
- Modify: `src/app/[locale]/(public)/register/RegisterForm.tsx`, `src/app/[locale]/(public)/actions.ts`, `src/app/[locale]/(staff)/admin/(panel)/page.tsx` (show names, search by name), `src/messages/*.json`
- Test: `tests/db/names.test.ts`

**Interfaces:**
- Produces:
  - `accounts.first_name text`, `accounts.last_name text` (nullable for staff).
  - `staff_list_accounts(p_status, p_search)` now returns `(id, email, first_name, last_name, city_id, status, created_at, profile_status)`. `profile_status` is `null` until Task 2 adds the table: write it as `null::text` here and replace it in Task 2.
  - The search matches email OR first OR last name, case-insensitive.
  - `staff_set_names(target uuid, p_first text, p_last text) returns void`. Requires `toggle_users`, `in_my_scope`, the same validation as sign-up, and `log_action('set_names', …)`. This is the only way to change names after sign-up (spec: the team corrects them, the user can't).
  - Sign-up metadata keys: `first_name`, `last_name`.

- [ ] **Step 1: Write failing tests** in `tests/db/names.test.ts`:
  - `signup stores trimmed names`: insert an auth user with metadata `{city_id, first_name:'  Fatima ', last_name:"Ben  Ali-O'Hara"}` → the account has `first_name='Fatima'`, `last_name="Ben Ali-O'Hara"` (inner spaces collapsed).
  - `signup without names fails`: names missing or `'   '` → insert throws `names_required`.
  - `arabic names accepted`: `first_name:'فاطمة'` works.
  - `staff invite needs no names`: `raw_app_meta_data {staff_invite:true}` → OK, names null.
  - `staff_set_names by coadmin of same city works; other city forbidden; user calling it forbidden`.
  - `user cannot update own names` (a direct update on accounts is refused by the existing RLS; assert unchanged).
  - `staff search by name`: as coadmin of the city, `staff_list_accounts(null,'fati')` returns that account and its `first_name`.
- [ ] **Step 2:** `npx vitest run tests/db/names.test.ts`. Expected: FAIL (column missing).
- [ ] **Step 3: Write migration `0010_real_names.sql`.**
  - Add the two columns.
  - Add `public.clean_name(text) returns text` (trim + collapse whitespace).
  - Replace `handle_new_user`: non-staff requires both names, 2–40 characters after cleaning, otherwise `raise exception 'names_required'`.
  - Recreate `staff_list_accounts` with the new return columns (drop it first) and re-apply its revoke/grant.
  - Backfill existing non-staff accounts: `first_name='Test'`, `last_name='Zawaj'` where null.
- [ ] **Step 4: Update the sign-up form and action.**
  - `RegisterForm`: two required `Field`s, `firstName`/`lastName`, before email.
  - Register action: pass them in `options.data` as `first_name`/`last_name`.
  - `signupErrorToState`: map `names_required` → `{ error: 'names' }`.
  - Messages: `auth.firstName`, `auth.lastName`, `auth.errors.names` in 3 languages.
- [ ] **Step 5: Show names in Membres.** Each row shows the name in bold, with the email under it. A "Corriger le nom" button in `UserActions` opens a small sheet that calls `staff_set_names`.
- [ ] **Step 6:** Run `npx vitest run` and `npx tsc --noEmit`. Expected: all green.
- [ ] **Step 7:** Commit `feat: real first and last name required at sign-up`.

### Task 2: Profiles, photos and review in the database

**Files:**
- Create: `supabase/migrations/0011_profiles.sql`
- Test: `tests/db/profiles.test.ts`

**Interfaces:**
- Produces:
  - Enum `public.profile_review` = `'draft','in_review','approved','returned'`.
  - Enum `public.sex` = `'male','female'`.
  - Enum `public.marital_past` = `'never','divorced','widowed'`.
  - Enum `public.yes_no_maybe` = `'yes','no','maybe'`.
  - Enum `public.practice` = `'practising','moderate','little'`.
  - Table `public.profiles(user_id uuid pk → accounts, display_name text not null, show_real_name bool not null default false, sex sex not null, birth_date date not null, marital_past marital_past, children_count smallint check 0..20, wants_children yes_no_maybe, willing_to_move yes_no_maybe, practice practice, job text, about text, consent_at timestamptz, review_status profile_review not null default 'draft', review_note text, reviewed_by uuid, reviewed_at timestamptz, approved_once bool not null default false, updated_at timestamptz)`.
  - Table `public.photos(id uuid pk default gen_random_uuid(), user_id uuid → accounts on delete cascade, storage_path text not null unique, position smallint not null, is_main bool not null default false, created_at timestamptz default now())`, with a unique partial index on `(user_id) where is_main`.
  - Function `submit_profile() returns void`. Rules: the caller is active with role `user`; 18+; `consent_at` is set (the function sets it if null); 5–8 photos; exactly one main photo (if none, it picks the lowest position). Then sets `in_review` and clears `review_note`.
  - Function `staff_review_queue() returns table(user_id, display_name, first_name, last_name, city_id, submitted_at timestamptz)`. Requires `review_photos` and scope; returns only `in_review`.
  - Function `staff_get_profile(target uuid) returns jsonb`. Returns the profile, the names, the email, and the photo ids ordered by position. Same permission as the queue.
  - Function `review_profile(target uuid, approve boolean, note text) returns void`. Approve → `approved`, `approved_once=true`. Otherwise `returned` with the note, and the note must be 3+ characters (`note_required`). Writes `log_action('review_profile', target, {approve})`.
  - Function `can_view_photo(photo uuid) returns boolean`. True for the owner, and for staff with `review_photos` whose scope covers the owner (`in_my_scope`). This is the only check the serving route uses.
  - `staff_list_accounts` gains a real `profile_status` (`p.review_status::text`).

- [ ] **Step 1: Write failing tests** in `tests/db/profiles.test.ts`. Helpers: an active user `u` in city A, coadmin `ca` of A, coadmin `cb` of B, a pending user `p`, and `addPhotos(n)`, which inserts n rows as the owner.
  - `active user creates own profile` (insert via RLS OK).
  - `pending user cannot create profile`.
  - `user cannot write another profile`.
  - `user cannot set review_status/approved_once/reviewed_by` (an update to those columns throws `forbidden` or leaves them unchanged; assert unchanged).
  - `submit needs 5 photos` → `photos_required`; with 5 → `in_review`.
  - `submit rejects under 18` → `too_young` (birth date today minus 17 years).
  - `submit with no main photo picks the first`.
  - `max 8 photos` (the 9th insert throws `too_many_photos`).
  - `coadmin of same city sees queue and approves`; `coadmin of other city gets forbidden`; `coadmin without review_photos permission gets forbidden` (`set_role_permission` off as super admin).
  - `return requires note` → `note_required`; with a note → `returned`, and the user can read `review_note`.
  - `after approval sex and birth_date are locked` → `locked_field`.
  - `after approval changing display_name sends back to in_review`; `changing job keeps approved`.
  - `after approval adding or deleting a photo sends back to in_review` (Review Focus 4); then `submit with 4 photos fails`.
  - `can_view_photo`: owner true; `ca` true; `cb` false; another user false; anon false.
  - `review is logged` (audit_log row with action `review_profile`).
- [ ] **Step 2:** `npx vitest run tests/db/profiles.test.ts`. Expected: FAIL.
- [ ] **Step 3: Write `0011_profiles.sql`.**
  - The enums, tables and functions above.
  - RLS:
    - profiles: owner select/insert/update when `accounts.status='active' and role='user'`; staff select through the functions only.
    - photos: owner select/insert/delete; no update except `position`/`is_main` by the owner.
  - `before update` trigger on profiles:
    - Reject changes to the review columns unless `current_setting('zawaj.reviewing', true)='on'` (set by `review_profile`/`submit_profile`).
    - Reject `sex`/`birth_date` changes when `approved_once` (`locked_field`).
    - Set `review_status='in_review'` when `display_name` changes and the status is `approved`.
    - Set `updated_at`.
  - `after insert or delete` trigger on photos:
    - If the owner's profile is `approved`, set `in_review` (using the same setting flag).
    - On insert, count rows > 8 → `too_many_photos`.
  - Storage bucket, guarded so PGlite skips it: `do $$ begin if exists (select 1 from pg_namespace where nspname='storage') then insert into storage.buckets (id,name,public) values ('photos','photos',false) on conflict do nothing; end if; end $$;`
  - Revoke/grant as in the Global Constraints.
- [ ] **Step 4:** Run `npx vitest run`. Expected: all green.
- [ ] **Step 5:** Commit `feat(db): profiles, photos and review`.

### Task 3: Photo processing and watermark library

**Files:**
- Create: `src/lib/photos/process.ts`, `src/lib/photos/watermark.ts`
- Test: `tests/unit/photos.test.ts`
- Modify: `package.json` (add `sharp`)

**Interfaces:**
- Produces:
  - `processUpload(input: Buffer): Promise<{ data: Buffer; width: number; height: number }>`.
    - Detects the real format with `sharp(input).metadata()`.
    - Only `jpeg|png|webp` are allowed; anything else throws `PhotoError('format')`.
    - More than 12 MB throws `PhotoError('size')`.
    - Then `.rotate()` (applies EXIF orientation), resizes inside 1600×1600 without enlarging, and outputs `webp({ quality: 82 })` with no metadata.
  - `class PhotoError extends Error { code: 'format' | 'size' }`.
  - `embedWatermark(webp: Buffer, code: string): Promise<Buffer>`.
    - Writes the code's bytes repeatedly into the least significant bit of the blue channel. The code is 8 characters `[0-9a-f]`, taken from the viewer id.
    - Output is lossless WebP.
  - `readWatermark(img: Buffer): Promise<string | null>`: returns the code if found.
  - `viewerCode(userId: string): string` = the first 8 hex characters of sha256(userId).

- [ ] **Step 1: Write failing tests:**
  - `rejects non-image`: `Buffer.from('MZ...')` → `PhotoError('format')`.
  - `rejects svg`: an SVG string → `format`.
  - `rejects oversize`: a 13 MB buffer → `size`.
  - `resizes and strips metadata`: a 3000×2000 JPEG generated with sharp and `withMetadata({exif:{IFD0:{Artist:'x'}}})` → output is 1600×1067 and `metadata().exif` is undefined.
  - `watermark round-trip`: `readWatermark(await embedWatermark(img, 'a1b2c3d4')) === 'a1b2c3d4'`.
  - `viewerCode is stable and 8 hex`.
- [ ] **Step 2:** `npx vitest run tests/unit/photos.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Install sharp (`npm i sharp`) and implement both files. They are server-only: start each with `import 'server-only'`, and add a vitest alias or mock for `server-only` if the existing config lacks one.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: photo processing and invisible watermark`.

### Task 4: Upload and serving routes

**Files:**
- Create: `src/app/api/photos/route.ts` (POST), `src/app/api/photo/[id]/route.ts` (GET), `src/app/[locale]/(user)/app/profile/photo-actions.ts` (server actions `deletePhoto(id)`, `setMainPhoto(id)`, `reorderPhotos(ids: string[])`)
- Test: `tests/unit/photo-routes.test.ts` (pure helpers only)

**Interfaces:**
- Consumes: `processUpload`, `PhotoError`, `embedWatermark`, `viewerCode` (Task 3); table `photos` and `can_view_photo` (Task 2); `createServerClient`, `createAdminClient`.
- Produces:
  - `POST /api/photos`, multipart field `file`.
    - Steps: signed-in user client → process → admin upload to `photos/<userId>/<uuid>.webp` → insert the row with the **user** client (RLS-checked, position = max+1, `is_main` if it is the first).
    - Responses: `201 {id}`, `400 {error:'format'|'size'|'too_many'}`, `401`.
    - If the row insert fails, delete the uploaded object.
  - `GET /api/photo/<id>`.
    - Check `can_view_photo(id)` with the user client. False or no session → `404`.
    - Otherwise: admin download → `embedWatermark(viewerCode(viewer))` → `200 image/webp`.
    - Headers: `Cache-Control: no-store, private, max-age=0`, `Content-Disposition: inline`, `X-Content-Type-Options: nosniff`.
  - `deletePhoto` removes the row with the user client first (RLS), then the object with admin.
- Helper to test: `parseUploadError(e: unknown): 'format'|'size'|'too_many'|'generic'`. Maps `PhotoError` codes and the Postgres message `too_many_photos`.

- [ ] **Step 1: Write a failing test** for `parseUploadError` (4 cases).
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement the routes and actions.** Set `export const runtime = 'nodejs'` in both routes (sharp needs Node). Read the Next 16 route-handler doc first.
- [ ] **Step 4:** Run `npx vitest run`, `npx tsc --noEmit` and `npm run build`. Expected: all green.
- [ ] **Step 5:** Commit `feat: photo upload and protected serving`.

### Task 5: Member area — menu, home status and profile editor

**Files:**
- Create:
  - `src/app/[locale]/(user)/app/layout.tsx` and `src/components/member/MemberNav.tsx`: bottom bar on mobile, sidebar from `md`.
  - `src/app/[locale]/(user)/app/profile/page.tsx`, `ProfileForm.tsx`, `PhotoManager.tsx`, `ProfilePreview.tsx`, `profile-actions.ts` (`saveProfile(form)`, `submitProfile()`).
  - `src/app/[locale]/(user)/app/settings/page.tsx`: language switch and sign out.
  - `src/components/ProtectedImage.tsx`.
- Modify: `src/app/[locale]/(user)/app/page.tsx` (status card), `src/messages/*.json` (namespace `member`)
- Test: `tests/unit/profile-validation.test.ts`

**Interfaces:**
- Consumes: Task 2 tables/functions, Task 4 routes and actions.
- Produces:
  - `ProfileInput` zod schema in `src/lib/profile/schema.ts`: fields as in the spec table, with the limits from the Global Constraints. `ageFrom(birth: string, today?: Date): number`.
  - `<ProtectedImage src alt className />`. Wraps the image with:
    - `onContextMenu`/`onDragStart` prevented, `draggable={false}`, `select-none`;
    - `[-webkit-touch-callout:none]`;
    - a transparent overlay div;
    - `blur-xl` while `document.visibilityState !== 'visible'`.
  - Nav items: Accueil `/app`, Mon profil `/app/profile`, Découvrir (disabled, "Bientôt"), Messages (disabled, "Bientôt"), Réglages `/app/settings`.

- [ ] **Step 1: Write failing tests** for the schema:
  - `display name 2–30 trimmed`;
  - `about max 500`;
  - `job max 60`;
  - `children 0–20`;
  - `ageFrom('2000-12-12', new Date('2026-12-11')) === 25`;
  - `birth date in the future rejected`;
  - `optional fields accept empty → null`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the schema, then the pages.**
  - **Home** shows one card per `review_status`, with no profile shown as "Crée ton profil":
    - `draft` → button to the editor;
    - `in_review` → waiting text;
    - `returned` → the note and a "Corriger" button;
    - `approved` → "Profil approuvé" and a preview link.
  - **Editor** blocks: Toi (display name, show real name toggle showing "Prénom Nom", sex, birth date — both disabled with a lock hint when `approved_once`) · Situation familiale (all optional) · Vie (practice, willing to move, job, about) · Photos (PhotoManager) · consent checkbox (first submission only) · **Enregistrer** (save draft) and **Envoyer pour vérification** (submit; disabled below 5 photos, with a counter "3/5").
  - **PhotoManager**: grid; add button (input `accept="image/jpeg,image/png,image/webp"`, client-side resize to 1600 px JPEG with a canvas before POST, a progress state per tile); star to set main; arrows to reorder; trash with confirm.
- [ ] **Step 4:** Run `npx vitest run`, `npx tsc --noEmit` and `npm run build`. Expected: all green.
- [ ] **Step 5:** Commit `feat(member): menu, profile editor and photo manager`.

### Task 6: Staff review page

**Files:**
- Create: `src/app/[locale]/(staff)/admin/(panel)/review/page.tsx`, `review/[id]/page.tsx`, `review/ReviewActions.tsx`, `review/actions.ts` (`approveProfile(id)`, `returnProfile(id, note)`)
- Modify: `(panel)/layout.tsx` (nav item "À vérifier" in Personnes, with a pending count from `staff_review_queue()`, shown when the role has `review_photos`), `(panel)/page.tsx` (profile status chip per row), `src/messages/*.json`

**Interfaces:**
- Consumes: `staff_review_queue`, `staff_get_profile`, `review_profile` (Task 2); `ProtectedImage` (Task 5); `/api/photo/<id>` (Task 4).

- [ ] **Step 1: Build the pages.**
  - **Queue:** cards with name, display name, centre and waiting time; empty state "Rien à vérifier".
  - **Detail:** all photos large and swipeable; real name; display name; sex; birth date **and** age; every field; email; centre.
  - **Bottom sticky bar:** Approuver / Demander une correction (opens a sheet with a required textarea).
  - After either action, redirect to the queue with a notice.
- [ ] **Step 2:** Run `npx tsc --noEmit`, `npx vitest run` and `npm run build`. Expected: all green.
- [ ] **Step 3:** Commit `feat(admin): profile review`.

### Task 7: Ship, seed the test account, check on mobile

- [ ] **Step 1:** Apply `0010` and `0011` to live Supabase with `apply_migration`. Run `get_advisors` (security) and fix any new warning in a `0012` migration.
- [ ] **Step 2:** Run `npm run build`, push `main` and `fase-1`, and wait for the Vercel deployment `READY`.
- [ ] **Step 3: Seed `test@test.com`.**
  - In the built-in browser, sign in as test@test.com.
  - Fill the profile: display name "Test", sex, birth date 1995-01-01, a few optional fields.
  - Upload 5 generated abstract images: gradients with shapes, made locally with sharp into `/mnt/user-data/outputs/test-photos/`, never photos of people.
  - Submit.
  - Approve with SQL: `select set_config('zawaj.reviewing','on',true)` and an update in one transaction via `execute_sql`, then log out.
- [ ] **Step 4: Mobile check.** At 360 px, with the local preview mock as in fase 1 (uncommitted), screenshot the member home in all four states, the editor (fr and ar), the photo grid, the review queue and the detail. Fix any overflow. Revert the mock.
- [ ] **Step 5: Live check.** `/api/photo/<id>` returns 404 when signed out, and the response headers show `no-store`.
- [ ] **Step 6:** Sync the changed files to `H:\Zawaj App` and update the README (migrations list, sharp).
- [ ] **Step 7: Final whole-branch review** (per executing-plans), fixes, then commit and push.
