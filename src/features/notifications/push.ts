import { supabase } from '../../lib/supabase'
import { VAPID_PUBLIC_KEY } from '../../lib/config'

export type EstadoPush = 'no-soportado' | 'sin-clave' | 'bloqueado' | 'inactivo' | 'activo'

const pushSoportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function clave(b64url: string) {
  const relleno = '='.repeat((4 - (b64url.length % 4)) % 4)
  const raw = atob((b64url + relleno).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

export async function estadoPush(): Promise<EstadoPush> {
  if (!pushSoportado()) return 'no-soportado'
  if (!VAPID_PUBLIC_KEY) return 'sin-clave'
  if (Notification.permission === 'denied') return 'bloqueado'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = reg ? await reg.pushManager.getSubscription() : null
  return sub && Notification.permission === 'granted' ? 'activo' : 'inactivo'
}

export async function activarPush() {
  const permiso = await Notification.requestPermission()
  if (permiso !== 'granted') throw new Error('No se otorgó el permiso de notificaciones.')
  const reg = await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: clave(VAPID_PUBLIC_KEY) as BufferSource
    }))
  const j = sub.toJSON()
  if (!j.endpoint || !j.keys) throw new Error('No se pudo crear la suscripción.')
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: 'endpoint' })
  if (error) throw new Error(error.message)
}

export async function desactivarPush() {
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = reg ? await reg.pushManager.getSubscription() : null
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

export async function probarLocal() {
  const reg = await navigator.serviceWorker.ready
  await reg.showNotification('Baños Móviles', {
    body: 'Las notificaciones funcionan en este dispositivo.',
    icon: './pwa-192.png'
  })
}
