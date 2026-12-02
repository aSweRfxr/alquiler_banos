// Edge Function "send-reminders": la llama pg_cron todos los días a las 8:00 (Argentina).
// Envía una notificación push por cada alquiler que vence en 2 días, mañana o hoy (con baños sin retirar).
// notification_log (clave primaria rental_id + event_type) garantiza que no haya duplicados.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const EVENTOS: Record<number, string> = { 2: 'dias_2', 1: 'dias_1', 0: 'hoy' }

type Ubic = { address: string; qty_rented: number; qty_picked_up: number }

Deno.serve(async (req) => {
  const secreto = Deno.env.get('CRON_SECRET')
  if (!secreto || req.headers.get('x-cron-secret') !== secreto) {
    return new Response('No autorizado', { status: 401 })
  }

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  webpush.setVapidDetails(
    Deno.env.get('VAPID_SUBJECT')!,
    Deno.env.get('VAPID_PUBLIC_KEY')!,
    Deno.env.get('VAPID_PRIVATE_KEY')!
  )

  const { data: alquileres, error } = await db
    .from('rental_summary')
    .select('id,owner_id,full_name,on_site,days_left,locations')
    .eq('status', 'activo')
    .gt('on_site', 0)
    .in('days_left', [0, 1, 2])
  if (error) return new Response(error.message, { status: 500 })

  let enviados = 0
  for (const a of alquileres ?? []) {
    const evento = EVENTOS[a.days_left as number]

    // Si ya existe el registro, ese aviso ya se envió: se omite.
    const { data: nuevo } = await db
      .from('notification_log')
      .upsert({ rental_id: a.id, event_type: evento }, { onConflict: 'rental_id,event_type', ignoreDuplicates: true })
      .select()
    if (!nuevo || nuevo.length === 0) continue

    const { data: subs } = await db
      .from('push_subscriptions')
      .select('id,endpoint,p256dh,auth')
      .eq('owner_id', a.owner_id)

    const dirs = (a.locations as Ubic[])
      .filter((l) => l.qty_rented > l.qty_picked_up)
      .map((l) => l.address)
      .join(' · ')
    const titulo = a.days_left === 0 ? 'Vence hoy' : a.days_left === 1 ? 'Vence mañana' : 'Vence en 2 días'
    const payload = JSON.stringify({
      title: titulo,
      body: `${a.full_name} · ${a.on_site} ${a.on_site === 1 ? 'baño' : 'baños'} · ${dirs}`,
      tag: `${a.id}-${evento}`,
      url: './'
    })

    let ok = 0
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload)
        ok++
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('id', s.id)
      }
    }
    // Si no llegó a ningún dispositivo, se libera el registro para poder reintentar.
    if (ok === 0) await db.from('notification_log').delete().eq('rental_id', a.id).eq('event_type', evento)
    else enviados += ok
  }

  return Response.json({ revisados: alquileres?.length ?? 0, enviados })
})
