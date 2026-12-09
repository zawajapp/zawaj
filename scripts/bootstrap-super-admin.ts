/**
 * Crea (o promueve) la cuenta del Super Admin. Se ejecuta una sola vez:
 *   npx tsx scripts/bootstrap-super-admin.ts tu@email.com
 * Necesita NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el entorno.
 * Al terminar muestra un enlace para elegir tu contraseña.
 */
import { createClient } from '@supabase/supabase-js';

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!email || !url || !key) {
    console.error('Uso: NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npx tsx scripts/bootstrap-super-admin.ts email');
    process.exit(1);
  }
  const admin = createClient(url, key, { auth: { persistSession: false } });

  const { data: existing } = await admin.from('accounts').select('id').eq('role', 'super_admin').maybeSingle();
  if (existing) {
    console.error('Ya existe un Super Admin. No se cambia nada.');
    process.exit(1);
  }

  let userId: string | undefined;
  const created = await admin.auth.admin.createUser({ email, email_confirm: true, app_metadata: { staff_invite: true }, user_metadata: { lang: 'fr' } });
  if (created.data.user) userId = created.data.user.id;
  else {
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    userId = data.users.find((u) => u.email?.toLowerCase() === email)?.id;
  }
  if (!userId) {
    console.error('No se pudo crear ni encontrar la cuenta:', created.error?.message);
    process.exit(1);
  }

  const { error } = await admin.from('accounts').update({ role: 'super_admin', status: 'active', city_id: null, activated_at: new Date().toISOString() }).eq('id', userId);
  if (error) {
    console.error('No se pudo asignar el rol:', error.message);
    process.exit(1);
  }
  const { data: link } = await admin.auth.admin.generateLink({ type: 'recovery', email });
  console.log('Super Admin listo:', email);
  if (link?.properties?.hashed_token) {
    console.log('Abre este enlace para elegir tu contraseña (sustituye TU-DOMINIO):');
    console.log(`https://TU-DOMINIO/auth/confirm?token_hash=${link.properties.hashed_token}&type=recovery&next=/fr/new-password`);
  }
}

main();
