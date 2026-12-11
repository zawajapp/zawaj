# Fase 5 · Estados, matrimonios y borrar mis datos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** «Conociendo a alguien», inactividad calculada, bodas marcadas por el CoAdmin con cifras públicas por ciudad, y borrado total de la cuenta por el propio miembro.

**Architecture:** Toda regla vive en Postgres (funciones `security definer`, mismo estilo que 0012/0014): `0015` añade el valor `married` al enum de estado (separado por la regla de Postgres sobre valores nuevos), `0016` lo demás. Las pantallas solo llaman a esas funciones. El borrado de cuenta es una acción de servidor que comprueba la contraseña, borra los archivos y llama a `auth.admin.deleteUser`; las cascadas hacen el resto.

**Tech Stack:** Next.js 16 App Router, next-intl (fr/ar/en), Supabase, Vitest + PGlite (`tests/db/harness.ts`).

**Spec:** `docs/superpowers/specs/2026-12-11-fase-5-estados-design.md`

## Global Constraints

- Textos en fr, ar y en; ninguna palabra de salud ni el nombre de la asociación (`tests/unit/forbidden-words.test.ts`).
- Funciones nuevas: `revoke ... from public, anon` y `grant ... to authenticated`, salvo ayudas internas (revocadas a todos) y `marriage_stats()` (también `anon`).
- `inactive_days` = 30 en `app_settings`; aviso de chat congelado: «Cette conversation est en pause».
- Nada de salida rápida, cierre automático ni PIN.
- Apóstrofo tipográfico (’) en francés, como el resto de textos.
- Cada visita se apunta como mucho una vez por hora.

## Review Focus

1. Alguien en «Conociendo a alguien» con una solicitud recibida pendiente intenta aceptarla → `you_dating`, la solicitud sigue pendiente.
2. Un miembro borra su cuenta estando en «Conociendo a alguien» con otra persona → a la otra se le quita la marca (FK `on delete set null` vía la solicitud borrada) y sus demás chats se descongelan.
3. Se deshace una boda tras borrar uno de los dos su cuenta → la cuenta que queda vuelve a activa y no falla por la fila nula.
4. Denuncia contra alguien que luego borra su cuenta → sigue en el panel para el CoAdmin de su ciudad, con «Compte supprimé».
5. Cuentas existentes al desplegar → `last_seen_at = now()`, nadie desaparece de «Découvrir» ese día.

Cada línea tiene su prueba en la tarea indicada (T2, T4, T3, T4, T1).

---

### Task 1: Inactividad (SQL)

**Files:**
- Create: `supabase/migrations/0016_estados.sql` (empieza aquí; T2–T4 añaden al final)
- Test: `tests/db/estados.test.ts`

**Interfaces:**
- Produces: `accounts.last_seen_at timestamptz not null default now()`; `touch_seen() returns void`; `is_recent(uid uuid) returns boolean` (interna); `discover_members` excluye no recientes; `get_member(target)` lanza `not_found` si `target` no es reciente y no hay interés mutuo; `send_intro` lanza `unavailable` si `target` no es reciente.

- [ ] **Step 1: Tests** en `tests/db/estados.test.ts` (copiar el `member()` de `hablar.test.ts`):
  - `existing members are recent right after deploy` — `is_recent` es true para un miembro recién creado.
  - `inactive members leave discover` — poner `last_seen_at = now() - interval '31 days'` a B; `discover_members` de A no lo incluye; `touch_seen()` como B; vuelve a salir.
  - `touch_seen writes at most once an hour` — con `last_seen_at = now() - interval '10 minutes'`, `touch_seen()` no lo cambia; con 2 horas, sí.
  - `cannot request an inactive member` — `send_intro` a B inactivo → error contiene `unavailable`; `get_member(B)` → `not_found`.
  - `mutual partners still see an inactive member and can write` — A y B con interés mutuo, B inactivo: `get_member(B)` funciona y `send_message` de A funciona.
  - `inactive_days comes from settings` — `update app_settings set value='5' where key='inactive_days'`; B con 6 días sale de «Découvrir».
- [ ] **Step 2:** `npx vitest run tests/db/estados.test.ts` → FAIL (`last_seen_at` no existe).
- [ ] **Step 3:** En `0016`: columna, ajuste `inactive_days` = `'30'`, `touch_seen()` (actualiza solo si `last_seen_at < now() - interval '1 hour'`), `is_recent` usando `setting_int('inactive_days')` con 30 por defecto, y `create or replace` de `discover_members`, `get_member` (partiendo de la versión de 0014) y `send_intro` (versión de 0014) con las condiciones de arriba.
- [ ] **Step 4:** Tests en verde, más `tests/db/encontrarse.test.ts` y `tests/db/hablar.test.ts`.
- [ ] **Step 5:** Commit `feat(db): inactivity computed from last visit`.

### Task 2: Conociendo a alguien (SQL)

**Files:** Modify `supabase/migrations/0016_estados.sql`; Test `tests/db/estados.test.ts`

**Interfaces:**
- Consumes: `is_open_chat`, `conversation_state`, `end_conversation`, `answer_intro`, `send_intro`, `get_member`, `discover_members` de 0014/T1.
- Produces:
  - `profiles.dating_intro uuid references intros(id) on delete set null`
  - `set_dating(intro uuid) returns void` — errores `forbidden`, `closed`, `already_dating`
  - `stop_dating() returns void`
  - `is_open_chat` falso si cualquiera de los dos tiene `dating_intro` distinto de esta conversación
  - `conversation_state` añade `paused boolean` (aceptada, los dos visibles, pero congelada), `i_dating_here boolean`
  - `get_member` añade `dating boolean` (el otro) y `me_dating boolean`
  - `discover_members` devuelve también `dating boolean`
  - `send_intro`: `dating` si el destino está conociendo a alguien, `you_dating` si lo estoy yo
  - `answer_intro(accept=true)`: `you_dating` / `dating` igual
  - `end_conversation`: limpia `dating_intro` de los dos si apuntaba a esa conversación
  - `my_dating()` returns table(intro_id uuid, other_name text) para «Mon profil»

- [ ] **Step 1: Tests:**
  - `dating freezes the other chats both ways` — A con chats con B y C; `set_dating(AB)`; `send_message` de A en AC y de C en AC → `closed`; en AB funciona; `conversation_state(AC)` para C → `paused=true, open=false`; `stop_dating()`; AC vuelve a admitir mensajes.
  - `only one at a time` — `set_dating(AB)` y luego `set_dating(AC)` → `already_dating`.
  - `no new requests while dating` — D envía a A → `dating`; A envía a D → `you_dating`; `discover_members` de D muestra A con `dating=true`.
  - `pending received requests can be declined but not accepted` (Review Focus 1) — D envió a A antes; A en dating; `answer_intro(true)` → `you_dating` y sigue `pending`; `answer_intro(false)` funciona.
  - `ending the dating conversation clears it` — `end_conversation(AB)` → `my_dating()` vacío, AC abierto.
  - `deleting the partner clears it` (Review Focus 2) — A dating con B; `delete from auth.users where id = B`; `dating_intro` de A es null y AC acepta mensajes.
  - `cannot date in a closed or foreign conversation` — `set_dating` sobre una conversación terminada → `closed`; sobre una ajena → `forbidden`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar en `0016` (replace de las funciones de 0014/T1 citadas). `set_dating` exige `is_active_member`, `is_participant` e `is_open_chat` antes de marcar.
- [ ] **Step 4:** Verde (`estados`, `encontrarse`, `hablar`).
- [ ] **Step 5:** Commit `feat(db): getting to know someone pauses other chats`.

### Task 3: Bodas (SQL)

**Files:**
- Create: `supabase/migrations/0015_married_status.sql` con `alter type public.account_status add value if not exists 'married';`
- Modify: `0016_estados.sql`; Test `tests/db/estados.test.ts`

**Interfaces:**
- Produces:
  - `marriages(id uuid pk, city_id uuid references cities, a uuid references accounts on delete set null, b uuid ... on delete set null, marked_by uuid, created_at timestamptz default now(), undone_at timestamptz)`, RLS sin políticas, `revoke all`
  - `marriage_partners(member uuid) returns table(user_id uuid, name text)` — personas con solicitud `accepted` o `ended` con el miembro, no casadas; requiere `mark_marriages` e `in_my_scope(member)`
  - `mark_married(member uuid, partner uuid) returns void` — errores `forbidden`, `not_partner`, `already_married`; las dos cuentas a `married`, `dating_intro` a null en los dos, fila en `marriages` con `city_id` del miembro, `log_action('mark_married', member)`
  - `unmark_married(member uuid) returns void` — solo `my_role() in ('admin','super_admin')`; `undone_at = now()`, cuentas que existan a `active`, `log_action('unmark_married', member)`
  - `staff_marriage_info(member uuid) returns jsonb` — `{status, partner_name, can_mark, can_undo}`
  - `marriage_stats() returns table(city_id uuid, name_ar text, name_fr text, name_en text, n int)` — solo bodas no deshechas, solo ciudades con n ≥ 1, `grant` también a `anon`

- [ ] **Step 1: Tests:**
  - `coadmin marks a mutual pair as married` — ambas cuentas `married`; desaparecen de `discover_members`; `send_message` en su conversación → `closed`; `marriage_stats()` da Nador 1.
  - `partner must be a mutual match` — pareja sin solicitud aceptada → `not_partner`; `marriage_partners` solo lista a B.
  - `coadmin of another city cannot mark` → `forbidden`; sin permiso `mark_marriages` → `forbidden`.
  - `married accounts cannot be marked again` → `already_married`.
  - `only admins undo, and chats reopen` — CoAdmin `unmark_married` → `forbidden`; Admin → cuentas `active`, el chat acepta mensajes, `marriage_stats()` vacío.
  - `undo after one of them deleted the account` (Review Focus 3) — borrar B de `auth.users`; `unmark_married(A)` funciona, A `active`, `marriage_stats()` vacío.
  - `stats show no names` — las columnas de `marriage_stats()` son exactamente `city_id, name_ar, name_fr, name_en, n`.
  - `marking clears dating` — A dating con B, se casan → `dating_intro` null en los dos.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar. El cambio de estado de cuenta va por `update accounts` dentro de la función, igual que `set_user_status`.
- [ ] **Step 4:** Verde, más la suite de base de datos completa (`npx vitest run tests/db`).
- [ ] **Step 5:** Commit `feat(db): marriages marked by staff, anonymous stats`.

### Task 4: Borrado y denuncias (SQL)

**Files:** Modify `0016_estados.sql`; Test `tests/db/estados.test.ts`

**Interfaces:**
- Produces:
  - `reports.reported_id` pasa a admitir null y su FK a `on delete set null`
  - `reports.reported_city uuid references cities`, rellenada para las existentes y en `report_member`
  - `staff_list_reports` con `left join` a accounts, ámbito `my_role() in ('admin','super_admin') or reported_city = my_city()`, y `reported_id` null cuando la cuenta no existe
  - `close_report` con ese mismo ámbito
  - `open_reports_count` con ese mismo ámbito

- [ ] **Step 1: Tests:**
  - `deleting a member erases all of it, both sides` — A con perfil, 5 fotos, WhatsApp, chat con B con mensajes de los dos, contacto compartido y lectura; `delete from auth.users where id = A`; cero filas de A en `accounts, profiles, photos, member_contacts, intros, messages, chat_reads, contact_shares`, y `my_conversations()` de B vacío.
  - `reports against a deleted member stay for the city team` (Review Focus 4) — B denuncia a A; se borra A; `staff_list_reports('open')` del CoAdmin de Nador tiene una fila con `reported_id` null y `close_report` funciona; el CoAdmin de Rabat no la ve.
  - `marriage count survives deletion` — boda A-B, se borra A, `marriage_stats()` sigue en 1.
- [ ] **Step 2:** FAIL (la denuncia se borra en cascada).
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Verde `npx vitest run tests/db`.
- [ ] **Step 5:** Commit `feat(db): deleted members keep reports and marriage counts, nothing else`.

### Task 5: Visitas y cuentas casadas (rutas)

**Files:**
- Modify: `src/lib/auth/routing.ts` (`Status` añade `'married'`; una cuenta `married` solo puede estar en `/married`, todo lo demás redirige ahí)
- Create: `src/app/[locale]/(user)/married/page.tsx` — felicitación + `signOut`, sin menú
- Modify: `src/app/[locale]/(user)/app/layout.tsx` — `supabase.rpc('touch_seen')` junto a las otras llamadas
- Modify: `src/messages/{fr,ar,en}.json` — `member.married.{title,body,signOut}`
- Test: `tests/unit/routing.test.ts`

- [ ] **Step 1: Tests** en `routing.test.ts`: `married members only reach /married` — `resolveRoute('/fr/app', {role:'user', status:'married', …})` → `/married`; `/fr/married` → null; `/fr/login` → `/married`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** `npx vitest run tests/unit` en verde. **Step 5:** Commit `feat: married accounts see a congratulations page; visits are recorded`.

### Task 6: Conociendo a alguien (pantallas de miembro)

**Files:**
- Modify: `src/app/[locale]/(user)/app/chat-actions.ts` — `setDating(intro)`, `stopDating()`; `ChatState` añade `paused`, `i_dating_here`; códigos `already_dating`
- Modify: `messages/[id]/Conversation.tsx` — en el menú ⋮ «Je fais connaissance avec cette personne» (si `open` y no `i_dating_here`) o «Arrêter» (si `i_dating_here`); franja «Vous faites connaissance avec cette personne» cuando `i_dating_here`; barra inferior con «Cette conversation est en pause» cuando `paused`
- Modify: `profile/page.tsx` — tarjeta con `my_dating()` y botón «Arrêter»
- Modify: `discover/page.tsx` — etiqueta «Fait connaissance» si `dating`
- Modify: `members/[id]/page.tsx` + `IntroActions.tsx` — si `dating`: etiqueta y sin botón de solicitud (texto «Cette personne fait connaissance avec quelqu’un»); si `me_dating`: texto «Vous faites connaissance avec quelqu’un : arrêtez pour envoyer une demande»
- Modify: `intro-actions.ts` / `RequestActions.tsx` — mapear `dating`, `you_dating`, `unavailable`
- Modify: `src/messages/{fr,ar,en}.json` — claves de todo lo anterior
- Test: `tests/unit/chat-errors.test.ts`

- [ ] **Step 1:** Test de que el mapeo de errores de `chat-actions` e `intro-actions` reconoce `already_dating`, `dating`, `you_dating` y `unavailable` (exportar las funciones `fail` existentes como `chatFail` / `introFail` si no lo están).
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** Unit en verde + `npx tsc --noEmit`. **Step 5:** Commit `feat: getting to know someone in chats, profile, discover and requests`.

### Task 7: Panel — bodas y denuncias de cuentas borradas

**Files:**
- Modify: `src/app/[locale]/(staff)/admin/(panel)/review/[id]/page.tsx` — sección «Mariage» con `staff_marriage_info`: si `can_mark`, desplegable de `marriage_partners` + «Marquer comme mariés» (con confirmación); si casada, «Marié(e) avec X» y, si `can_undo`, «Annuler le mariage»
- Create: `src/app/[locale]/(staff)/admin/(panel)/review/[id]/MarriageActions.tsx`
- Modify: `(panel)/actions.ts` — `markMarried(member, partner)`, `unmarkMarried(member)`
- Modify: `(panel)/page.tsx` y `UserActions.tsx` — filtro y etiqueta `married`, sin botones de activar/desactivar para casados
- Modify: `(panel)/reports/page.tsx` — «Compte supprimé» cuando `reported_id` es null
- Modify: `src/messages/{fr,ar,en}.json` — `admin.marriage.*`, `admin.users.status.married`, `admin.reports.deleted`
- Test: `tests/unit/admin-marriage.test.ts` — el mapeo de errores `not_partner`, `already_married`, `forbidden`

- [ ] Steps 1–5 como en T6. Commit `feat(admin): mark and undo marriages, deleted accounts in reports`.

### Task 8: Borrar mi cuenta

**Files:**
- Create: `src/app/[locale]/(user)/app/settings/delete-actions.ts` — `deleteMyAccount(password: string): Promise<{ok:false; error:'wrong_password'|'generic'} | never>`: comprueba la contraseña con un cliente nuevo sin sesión (`signInWithPassword` con el email de la sesión), exige `role = 'user'`, borra de Storage los `storage_path` de sus fotos, `admin.auth.admin.deleteUser(id)`, cierra sesión y `redirect` a `/{locale}?deleted=1`
- Create: `settings/DeleteAccount.tsx` — botón «Supprimer mon compte» → hoja con el aviso, campo de contraseña y «Supprimer définitivement»
- Modify: `settings/page.tsx`; la página pública de inicio muestra «Votre compte a été supprimé» con `?deleted=1`
- Modify: `src/messages/{fr,ar,en}.json` — `member.settings.delete.*`, aviso de inicio
- Test: `tests/unit/delete-account.test.ts` — `parseDeleteError` (`Invalid login credentials` → `wrong_password`, cualquier otro → `generic`)

- [ ] Steps 1–5. Commit `feat: members can delete their account and everything in it`.

### Task 9: Matrimonios logrados

**Files:**
- Create: `src/components/MarriageStats.tsx` (servidor) — llama a `marriage_stats()`; no pinta nada si está vacío; total + «Ciudad n» separados por « · », nombre de ciudad en el idioma actual
- Modify: página pública de inicio y `src/app/[locale]/(user)/app/page.tsx`
- Modify: `src/messages/{fr,ar,en}.json` — `marriages.title` con plural (`{count, plural, one {# mariage} other {# mariages}}`)
- Test: `tests/unit/marriage-stats.test.ts` — `formatStats(rows, locale)` ordena por n desc y omite n = 0

- [ ] Steps 1–5. Commit `feat: anonymous marriages per city on the home pages`.

### Task 10: Comprobación final

- [ ] `npx vitest run` completo, `npx tsc --noEmit` y `npx next build` en verde.
- [ ] Revisión de toda la rama por un revisor nuevo (executing-plans).
- [ ] **Pedir confirmación al propietario** antes de aplicar `0015` y `0016` en la base de datos real; luego publicar, copiar a `H:\Zawaj App` y explicar cómo probar.
