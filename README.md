# Zawaj

App web privada de búsqueda de matrimonio para los miembros de la asociación.
Diseño: `docs/superpowers/specs/2026-12-09-zawaj-design.md` · Plan de la fase 1: `docs/superpowers/plans/2026-12-09-fase-1-base.md`

## Poner la app en marcha (una sola vez)

### 1. Supabase
1. Entra en tu proyecto de Supabase.
2. **SQL Editor** → pega y ejecuta, **en orden**, los archivos de `supabase/migrations/` (`0001` … `0009`) — ya aplicadas en el proyecto zawajapp.
3. **Authentication → Providers → Email**: deja activado «Confirm email».
4. **Authentication → Multi-Factor** (o «MFA»): deja activado **TOTP** (el segundo factor es opcional; cada miembro del equipo decide en «Sécurité»).
5. **Authentication → Email Templates**:
   - «Confirm signup» → pega el contenido de `supabase/templates/confirm_signup.html`. Asunto sugerido: `Zawaj`.
   - «Reset password» → pega `supabase/templates/reset_password.html`. Asunto sugerido: `Zawaj`.
6. **Authentication → URL Configuration**: en «Site URL» pon la dirección de la app en Vercel (por ejemplo `https://zawaj.vercel.app`).
7. **Project Settings → API**: copia la URL, la clave `anon` y la clave `service_role`.

### 2. Vercel
1. Importa el repositorio `zawajapp/zawaj`.
2. En **Settings → Environment Variables** añade las cuatro de `.env.example`
   (`CRON_SECRET`: una cadena larga al azar que inventes tú).
3. Despliega. La purga diaria de cuentas sin activar ya queda programada (`vercel.json`).

### 3. Tu cuenta de Super Admin
En tu ordenador, dentro de la carpeta del proyecto:
```
npm install
NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npx tsx scripts/bootstrap-super-admin.ts tu@email.com
```
Abre el enlace que muestra (cambiando `TU-DOMINIO` por tu dirección de Vercel), elige la contraseña, entra y configura el segundo factor con una app de autenticación.

### 4. Primeros pasos en el panel
1. **Villes / Ciudades**: crea las ciudades con la dirección y el horario de cada centro.
2. **Équipe / Equipo**: añade Admins y CoAdmins (cada CoAdmin con su ciudad).
3. **Permissions / Permisos**: ajusta qué puede hacer cada rol.

## Para desarrollar
```
npm install
npm test          # pruebas (base de datos simulada con PGlite + lógica)
npm run dev       # app local (necesita un .env.local con las variables)
```
