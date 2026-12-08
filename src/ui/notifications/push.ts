import { useEffect } from 'react';
import { create } from 'zustand';
import { getSupabaseClient } from '../../adapters/supabaseSync';
import { base64UrlDecode } from '../../notify/webPush';

/**
 * Notificaciones push de este dispositivo (PWA instalada en el iPhone o navegador con service worker). La app solo
 * suscribe el dispositivo y guarda la suscripción en Supabase; qué avisar y cuándo lo decide el servidor
 * (supabase/functions/tasky-notify).
 */

/** Clave pública VAPID (la privada es un secreto de la función `tasky-notify`). */
const VAPID_PUBLIC_KEY = 'BGr7Y6rnbRaYFgKwvOb0SGy_PHbR0YL-sFs0rPuDqlfFjkKqyhPgDh4SI5IlFi3TUIf-J4muxe5gZ9TLJAjcliE';

/**
 * unsupported: sin service worker o sin Push (en el iPhone, solo funciona abriendo Tasky desde la pantalla de inicio).
 * denied: el usuario las ha bloqueado (se reactivan desde Ajustes del sistema).
 */
export type PushStatus = 'checking' | 'unsupported' | 'denied' | 'off' | 'on';

export const usePush = create<{ status: PushStatus }>()(() => ({ status: 'checking' }));
const set = (status: PushStatus) => usePush.setState({ status });

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

/** Guarda (o actualiza: p. ej. la zona horaria) la suscripción de este dispositivo en el servidor. */
async function save(subscription: PushSubscription) {
  const client = getSupabaseClient();
  if (!client) throw new Error('Inicia sesión para recibir notificaciones.');
  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error('El navegador no ha dado una suscripción válida.');
  const { error } = await client.from('push_subscriptions').upsert(
    { endpoint, p256dh: keys.p256dh, auth: keys.auth, time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone, updated_at: new Date().toISOString() },
    { onConflict: 'endpoint' },
  );
  if (error) throw new Error(`No se pudo guardar la suscripción: ${error.message}`);
}

let refreshing: Promise<void> | null = null;

/** Comprueba el estado real (y refresca la suscripción en el servidor si ya estaba activa). */
export function refreshPush(): Promise<void> {
  refreshing ??= (async () => {
    try {
      const reg = await registration();
      if (!reg) return set('unsupported');
      if (Notification.permission === 'denied') return set('denied');
      const subscription = await reg.pushManager.getSubscription();
      set(subscription && Notification.permission === 'granted' ? 'on' : 'off');
      if (subscription) await save(subscription).catch((e) => console.error(e));
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** Pide permiso y suscribe este dispositivo. Debe llamarse desde un toque del usuario (requisito de iOS). */
export async function enablePush(): Promise<boolean> {
  const reg = await registration();
  if (!reg) {
    set('unsupported');
    return false;
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    set(permission === 'denied' ? 'denied' : 'off');
    return false;
  }
  const subscription =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlDecode(VAPID_PUBLIC_KEY) }));
  await save(subscription);
  set('on');
  return true;
}

/** Da de baja este dispositivo (también al cerrar sesión, para que no reciba los avisos de otra cuenta). */
export async function disablePush(): Promise<void> {
  const reg = await registration();
  const subscription = await reg?.pushManager.getSubscription();
  if (!subscription) return;
  await getSupabaseClient()?.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint);
  await subscription.unsubscribe();
  set('off');
}

/** Estado de las notificaciones de este dispositivo; la primera vez que se usa, se comprueba. */
export function usePushStatus(): PushStatus {
  const status = usePush((s) => s.status);
  useEffect(() => {
    if (usePush.getState().status === 'checking') void refreshPush();
  }, []);
  return status;
}

/** Texto para cuando no se pueden activar. */
export const PUSH_HELP: Partial<Record<PushStatus, string>> = {
  unsupported: 'Para recibir avisos en el iPhone, abre Tasky desde su icono de la pantalla de inicio.',
  denied: 'Las notificaciones están bloqueadas: actívalas en Ajustes › Notificaciones › Tasky.',
};
