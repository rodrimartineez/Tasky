// Avisos push de Tasky (Supabase Edge Function). La llama pg_cron cada 5 minutos (ver
// supabase/migrations_notificaciones.sql) con la cabecera x-cron-secret, que se comprueba contra el Vault.
// La lógica está en src/notify/, empaquetada en dist/notify.js por `npm run notify:build`.
//
// Secretos de la función: VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY. Se despliega con --no-verify-jwt: la
// protege el secreto de pg_cron.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { runNotifications } from './dist/notify.js';

const env = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Falta el secreto ${name}.`);
  return value;
};

Deno.serve(async (req) => {
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const secret = req.headers.get('x-cron-secret');
  const { data: allowed } = secret ? await db.rpc('tasky_notify_secret_ok', { p_secret: secret }) : { data: false };
  if (allowed !== true) return new Response('Forbidden', { status: 403 });

  const result = await runNotifications(db, {
    publicKey: env('VAPID_PUBLIC_KEY'),
    privateKey: env('VAPID_PRIVATE_KEY'),
    subject: 'https://tasky-2dd.pages.dev',
  });
  return Response.json(result);
});
