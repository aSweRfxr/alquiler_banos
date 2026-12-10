// Edge Function "send-reminders": la llama pg_cron todos los días a las 8:00 (Argentina).
// 1) Avisos de vencimiento: 2 días, mañana y hoy (alquileres con baños sin retirar).
// 2) Avisos de limpieza interna: el día que corresponde cada limpieza.
// Las tablas de registro (notification_log / cleaning_notification_log) evitan duplicados.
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

  // Envía a todos los dispositivos del dueño. Devuelve cuántos recibieron el aviso.
  async function enviar(ownerId: string, payload: string): Promise<number> {
    const { data: subs } = await db
      .from('push_subscriptions')
      .select('id,endpoint,p256dh,auth')
      .eq('owner_id', ownerId)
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
    return ok
  }

  const baños = (n: number) => `${n} ${n === 1 ? 'baño' : 'baños'}`

  // ===== 1) Vencimientos =====
  const { data: alquileres, error } = await db
    .from('rental_summary')
    .select('id,owner_id,order_no,full_name,on_site,days_left,locations')
    .eq('status', 'activo')
    .gt('on_site', 0)
    .in('days_left', [0, 1, 2])
  if (error) return new Response(error.message, { status: 500 })

  let enviados = 0
  for (const a of alquileres ?? []) {
    const evento = EVENTOS[a.days_left as number]
    const { data: nuevo } = await db
      .from('notification_log')
      .upsert({ rental_id: a.id, event_type: evento }, { onConflict: 'rental_id,event_type', ignoreDuplicates: true })
      .select()
    if (!nuevo || nuevo.length === 0) continue

    const dirs = (a.locations as Ubic[])
      .filter((l) => l.qty_rented > l.qty_picked_up)
      .map((l) => l.address)
      .join(' · ')
    const titulo = a.days_left === 0 ? 'Vence hoy' : a.days_left === 1 ? 'Vence mañana' : 'Vence en 2 días'
    const ok = await enviar(
      a.owner_id,
      JSON.stringify({
        title: titulo,
        body: `Pedido N.º ${a.order_no} · ${a.full_name} · ${baños(a.on_site)} · ${dirs}`,
        tag: `${a.id}-${evento}`,
        url: './'
      })
    )
    if (ok === 0) await db.from('notification_log').delete().eq('rental_id', a.id).eq('event_type', evento)
    else enviados += ok
  }

  // ===== 2) Limpiezas: aviso el día anterior y el mismo día (fecha de Argentina, UTC-3 sin horario de verano) =====
  const ahoraAR = new Date(Date.now() - 3 * 60 * 60 * 1000)
  const hoy = ahoraAR.toISOString().slice(0, 10)
  const manana = new Date(ahoraAR.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const { data: limpiezas, error: e2 } = await db
    .from('rental_cleanings')
    .select('id,rental_id,due_date')
    .in('due_date', [hoy, manana])
    .is('done_on', null)
  if (e2) return new Response(e2.message, { status: 500 })

  let avisosLimpieza = 0
  const ids = [...new Set((limpiezas ?? []).map((l) => l.rental_id as string))]
  if (ids.length > 0) {
    const { data: info } = await db
      .from('rental_summary')
      .select('id,owner_id,order_no,full_name,on_site,locations')
      .in('id', ids)
      .eq('status', 'activo')
      .gt('on_site', 0)
    const porId = new Map((info ?? []).map((a) => [a.id as string, a]))

    for (const l of limpiezas ?? []) {
      const a = porId.get(l.rental_id as string)
      if (!a) continue
      const evento = l.due_date === hoy ? 'hoy' : 'dia_antes'
      const { data: nuevo } = await db
        .from('cleaning_notification_log')
        .upsert({ cleaning_id: l.id, event_type: evento }, { onConflict: 'cleaning_id,event_type', ignoreDuplicates: true })
        .select()
      if (!nuevo || nuevo.length === 0) continue

      const dirs = (a.locations as Ubic[])
        .filter((u) => u.qty_rented > u.qty_picked_up)
        .map((u) => u.address)
        .join(' · ')
      const ok = await enviar(
        a.owner_id,
        JSON.stringify({
          title: evento === 'hoy' ? 'Limpieza de baños hoy' : 'Limpieza de baños mañana',
          body: `Pedido N.º ${a.order_no} · ${a.full_name} · ${baños(a.on_site)} · ${dirs}`,
          tag: `limpieza-${l.id}-${evento}`,
          url: './'
        })
      )
      if (ok === 0) await db.from('cleaning_notification_log').delete().eq('cleaning_id', l.id).eq('event_type', evento)
      else avisosLimpieza += ok
    }
  }

  return Response.json({ revisados: alquileres?.length ?? 0, enviados, limpiezas: avisosLimpieza })
})
