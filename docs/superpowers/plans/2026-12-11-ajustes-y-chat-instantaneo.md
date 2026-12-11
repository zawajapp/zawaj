# Ajustes en el panel y chat instantáneo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Los cinco valores de reglas editables por el Super Admin desde el panel, leídos por todas las reglas y textos, y mensajes de chat que llegan al instante.

**Architecture:** Migración `0017_ajustes_realtime.sql`:
- dos claves nuevas en `app_settings` y las funciones que leen ajustes en vez de números fijos;
- `set_setting` / `public_settings`;
- un disparador sobre `messages` que llama a `realtime.send`, solo si existe el esquema `realtime`, como hace `chat_key` con el Vault;
- una regla sobre `realtime.messages` que deja escuchar `chat:<id>` solo a los participantes.

En la app: un contexto con los ajustes en la zona de miembros, la pantalla del panel y la suscripción en `Conversation.tsx`.

**Tech Stack:** Next.js 16, next-intl, Supabase (Realtime broadcast privado), Vitest + PGlite.

**Spec:** `docs/superpowers/specs/2026-12-11-ajustes-y-chat-instantaneo-design.md`

## Global Constraints

- Límites:

  | Clave | Mínimo | Máximo |
  |---|---|---|
  | `end_wait_hours` | 0 | 720 |
  | `messages_per_minute` | 5 | 120 |
  | `inactive_days` | 7 | 365 |
  | `declined_wait_days` | 0 | 365 |
  | `max_pending` | 1 | 20 |

- Valores iniciales de las claves nuevas: `declined_wait_days` = 30, `max_pending` = 5.
- Solo `super_admin` cambia ajustes. Cada cambio va al historial como `set_setting` con `{key, from, to}`.
- El aviso de Realtime nunca lleva el texto del mensaje, solo `{intro}`.
- Textos en fr, ar y en; prueba de palabras prohibidas; apóstrofo ’ en francés.
- Horas: si son múltiplo de 24 y valen 48 o más, se muestran como días; si no, como horas.

## Review Focus

1. Ajuste cambiado a 0 días de espera tras un rechazo: se puede volver a enviar al momento, y el texto no dice «0 jours» de forma absurda. Muestra la variante «dès maintenant». (T1, T3)
2. `max_pending` bajado por debajo de las pendientes que alguien ya tiene: las que tiene se quedan, pero no puede enviar más hasta bajar del nuevo límite. (T1)
3. Si `realtime.send` falla, el mensaje se guarda igual. (T2)
4. Alguien que no está en la conversación intenta escuchar `chat:<id>`, o un topic con un id que no es un UUID: denegado, sin error. (T2)
5. Varios avisos seguidos en el navegador no duplican mensajes: se descartan por id, como ya hace la búsqueda periódica. (T4, revisión manual)

---

### Task 1: Ajustes en la base de datos

**Files:**
- Create: `supabase/migrations/0017_ajustes_realtime.sql`
- Create: `src/lib/settings/limits.ts`
- Test: `tests/db/ajustes.test.ts`

**Interfaces:**
- Produces:
  - `SETTING_KEYS` = `['end_wait_hours','messages_per_minute','inactive_days','declined_wait_days','max_pending'] as const`
  - `SETTING_LIMITS: Record<SettingKey, {min:number; max:number}>` en `limits.ts`
  - SQL `set_setting(p_key text, p_value int) returns void`, con errores `forbidden`, `unknown_setting`, `out_of_range`
  - SQL `public_settings() returns jsonb` con las cinco claves, `grant` a `authenticated`
  - `send_intro` y `get_member` (redefinidos desde 0016) usan `setting_int('declined_wait_days')` (30 por defecto) y `setting_int('max_pending')` (5 por defecto)

- [ ] **Step 1: Tests** (`tests/db/ajustes.test.ts`, mismo `member()` que `estados.test.ts`):
  - `super admin changes every setting within limits` — para cada clave de `SETTING_LIMITS`: con `min` y `max` funciona; con `min-1` y `max+1` da `out_of_range`; `public_settings()` devuelve el último valor guardado.
  - `nobody else changes settings` — Admin y CoAdmin → `forbidden`; clave inventada → `unknown_setting`.
  - `changes are in the audit log` — fila `set_setting` con `details = {key:'max_pending', from:5, to:3}`.
  - `declined wait follows the setting` — A envía a B, B rechaza; con 30, reenviar → `wait`; `set_setting('declined_wait_days', 0)` → reenviar funciona.
  - `max pending follows the setting and keeps existing ones` (Review Focus 2) — A con 3 pendientes; `max_pending` = 2; las 3 siguen; una cuarta → `too_many_pending`.
  - `members read the public settings` — un miembro llama a `public_settings()` y recibe las cinco claves con números.
- [ ] **Step 2:** `npx vitest run tests/db/ajustes.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `0017` (primera parte) y `limits.ts`. Los límites del SQL son los mismos que los de la tabla de Global Constraints.
- [ ] **Step 4:** Verde, más `tests/db/estados.test.ts` y `tests/db/encontrarse.test.ts`.
- [ ] **Step 5:** Commit `feat(db): owner-editable settings for request rules`.

### Task 2: Aviso en tiempo real (base de datos)

**Files:** Modify `0017_ajustes_realtime.sql`; Test `tests/db/ajustes.test.ts`

**Interfaces:**
- Produces:
  - `can_listen_chat(topic text) returns boolean` (security definer, `grant` a `authenticated`): `topic` es `chat:<uuid>` y `is_participant(uuid, auth.uid())`; cualquier topic mal formado da false, sin error
  - un disparador `after insert on messages` que, si existe el esquema `realtime`, ejecuta `realtime.send(jsonb_build_object('intro', new.intro_id), 'new', 'chat:' || new.intro_id, true)` dentro de `begin … exception when others then null; end`
  - una regla `chat participants receive` sobre `realtime.messages`, `for select to authenticated using (extension = 'broadcast' and public.can_listen_chat(realtime.topic()))`, creada con `execute` dentro de un bloque `do` solo si existe el esquema `realtime`

- [ ] **Step 1: Tests:**
  - `only participants can listen` — `can_listen_chat('chat:'||intro)` es true para los dos y false para un tercero; `can_listen_chat('chat:no-es-uuid')` y `can_listen_chat('otra')` son false sin error (Review Focus 4).
  - `a new message sends a notice without its text` — crear en la prueba un esquema `realtime` falso con `realtime.sent(payload jsonb, event text, topic text, private boolean)` y `realtime.send(...)` que inserte ahí, y volver a crear el disparador después (o crear el esquema falso antes de que el disparador lo compruebe, porque la comprobación se hace en cada inserción); `send_message` → una fila con `topic = 'chat:'||intro`, `event='new'`, `private=true`, y `payload` es exactamente `{"intro": "<id>"}`.
  - `a failing notice never blocks the message` (Review Focus 3) — un `realtime.send` falso que hace `raise exception`; `send_message` funciona y el mensaje se lee.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** Verde con `tests/db`. **Step 5:** Commit `feat(db): private realtime notice on new chat messages`.

### Task 3: Textos con los valores de los ajustes

**Files:**
- Create: `src/lib/settings/format.ts`
- Create: `src/components/SettingsContext.tsx`
- Modify: el layout de miembros (`public_settings` + `SettingsProvider`), `IntroActions.tsx`, `members/[id]/page.tsx`, `RequestActions.tsx`, `Conversation.tsx`
- Modify: `src/messages/{fr,ar,en}.json`
- Test: `tests/unit/settings-format.test.ts`

**Interfaces:**
- Produces:
  - `waitParts(hours: number): { unit: 'hours' | 'days'; n: number }` — `48 → {days, 2}`, `24 → {hours, 24}`, `36 → {hours, 36}`, `0 → {hours, 0}`
  - `SettingsProvider({ settings })` y `useSettings(): PublicSettings`, con `PublicSettings` = `Record<SettingKey, number>`
- **Claves de texto que pasan a usar parámetros (en los tres idiomas):**
  - `member.member.declinedHint` y `member.member.errors.wait` → `{days}`, con plural, y la variante para 0
  - `member.member.errors.too_many_pending` → `{count}`
  - `member.member.errors.ended_wait`, `member.member.endedWaitHint` y `member.chat.endConfirm` → `{unit, n}`, con un `select` entre horas y días y su plural

- [ ] **Step 1: Test** de `waitParts` con los cuatro casos de arriba, y de que cada clave de la lista se formatea en los tres idiomas con valores de ejemplo sin error y contiene el número. Usar `createTranslator` de next-intl con los JSON.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar; las pantallas pasan los valores de `useSettings()`, o de `public_settings` en las páginas de servidor. **Step 4:** Tests unitarios en verde + `npx tsc --noEmit`. **Step 5:** Commit `feat: rule texts follow the settings`.

### Task 4: Pantalla de ajustes en el panel y chat instantáneo en la app

**Files:**
- Create: `src/app/[locale]/(staff)/admin/(panel)/settings/page.tsx` — si el rol no es `super_admin`, `notFound()`. Un formulario con un campo numérico por ajuste, con `min`/`max` de `SETTING_LIMITS`, la unidad y una línea de ayuda; «Enregistrer» por fila.
- Create: `src/app/[locale]/(staff)/admin/(panel)/settings/SettingRow.tsx` y `settings/actions.ts` — `saveSetting(key, value): Promise<{ok:true}|{ok:false; error:'out_of_range'|'forbidden'|'generic'}>`
- Modify: `(panel)/layout.tsx` — elemento «Réglages» en el grupo «setup», solo para `super_admin`, con el icono `settings`; `PanelChrome.tsx` añade ese icono
- Modify: `audit/page.tsx` y los textos — etiqueta para `set_setting`
- Modify: `src/app/[locale]/(user)/app/messages/[id]/Conversation.tsx` — al montar:
  1. `createBrowserClient()` y `await sb.realtime.setAuth()`;
  2. `sb.channel(\`chat:${intro}\`, { config: { private: true } }).on('broadcast', { event: 'new' }, fetchNew).subscribe()`;
  3. `removeChannel` al desmontar.

  `fetchNew` usa una referencia a la última fecha, para no quedarse con un valor viejo, y descarta duplicados por id. La búsqueda cada 5 s se queda.
- Modify: `src/messages/{fr,ar,en}.json` — `admin.nav.settings`, `admin.settings.*` (título, una etiqueta y una ayuda por clave, unidades, guardado, errores) y `admin.audit.actions.set_setting`
- Test: `tests/unit/settings-actions.test.ts` — `settingFail` (`out_of_range`, `forbidden` / 42501, otro → `generic`) en `src/lib/settings/errors.ts`

- [ ] Steps 1–5 como en las tareas anteriores. Commit `feat: settings screen for the owner, instant chat`.

### Task 5: Comprobación final

- [ ] `npx vitest run`, `npx tsc --noEmit` y `next build` en verde.
- [ ] Revisión de toda la rama por un revisor nuevo.
- [ ] **Pedir confirmación al propietario** antes de aplicar `0017` en la base de datos real; luego publicar, copiar a `H:\Zawaj App` y probar en el navegador que un mensaje llega sin esperar.
