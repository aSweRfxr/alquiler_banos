import { useEffect, useMemo, useState } from 'react'
import { Icono } from '../../components/Icons'
import { pill, ui } from '../../components/ui'
import { hoyISO, mensaje } from '../../lib/format'
import { enlacesMaps, geocodificar, ordenarPorCercania, posicionActual } from '../../lib/geo'
import type { Punto } from '../../lib/geo'
import type { Alquiler } from '../../lib/types'

type Tipo = 'retiro' | 'limpieza'
type Parada = {
  id: string
  tipo: Tipo
  detalle: string
  direccion: string
  punto: Punto | null
  cliente: string
  telefono: string
  cantidad: number
  nota: string
}

function textoLimpieza(fechaISO: string | null, hoy: string) {
  if (!fechaISO) return 'Limpieza pendiente'
  const dias = Math.round((new Date(`${hoy}T00:00:00`).getTime() - new Date(`${fechaISO}T00:00:00`).getTime()) / 864e5)
  return dias <= 0 ? 'Toca hoy' : `Atrasada ${dias} ${dias === 1 ? 'día' : 'días'}`
}

export default function RouteView({ lista }: { lista: Alquiler[] }) {
  const [orden, setOrden] = useState<string[]>([])
  const [quitadas, setQuitadas] = useState<Record<string, boolean>>({})
  const [buscando, setBuscando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [inicio, setInicio] = useState<Punto | null>(null)
  const [ubicando, setUbicando] = useState(true)
  const [volver, setVolver] = useState(true)

  async function actualizarUbicacion() {
    setUbicando(true)
    setInicio(await posicionActual())
    setUbicando(false)
  }
  useEffect(() => {
    void actualizarUbicacion()
  }, [])

  const hoy = hoyISO()
  // Paradas = retiros (alquileres vencidos) + limpiezas (alquileres vigentes a los que ya les toca limpieza).
  const base = useMemo<Parada[]>(() => {
    const paradasDe = (a: Alquiler, tipo: Tipo, detalle: string): Parada[] =>
      a.locations
        .filter((l) => l.qty_rented > l.qty_picked_up)
        .map((l) => ({
          id: l.id,
          tipo,
          detalle,
          direccion: l.address,
          punto: l.lat !== null && l.lng !== null ? { lat: l.lat, lon: l.lng } : null,
          cliente: a.full_name,
          telefono: a.phone,
          cantidad: l.qty_rented - l.qty_picked_up,
          nota: a.notes ?? ''
        }))
    const activos = lista.filter((a) => a.status === 'activo' && a.on_site > 0)
    const retiros = activos
      .filter((a) => a.days_left <= 0)
      .flatMap((a) => paradasDe(a, 'retiro', a.cleaning_due ? 'También tenía limpieza pendiente' : ''))
    const limpiezas = activos
      .filter((a) => a.days_left > 0 && a.cleaning_due)
      .flatMap((a) => paradasDe(a, 'limpieza', textoLimpieza(a.next_cleaning, hoy)))
    return [...retiros, ...limpiezas]
  }, [lista, hoy])
  const cantRetiros = base.filter((p) => p.tipo === 'retiro').length
  const cantLimpiezas = base.length - cantRetiros

  const paradas = useMemo(() => {
    const pos = new Map(orden.map((k, i) => [k, i] as [string, number]))
    return [...base].sort((a, b) => (pos.get(a.id) ?? 1e6) - (pos.get(b.id) ?? 1e6))
  }, [base, orden])

  const elegidas = paradas.filter((p) => !quitadas[p.id])
  const enlaces = enlacesMaps(elegidas.map((p) => ({ direccion: p.direccion, punto: p.punto })), inicio, volver)

  function mover(i: number, d: -1 | 1) {
    const j = i + d
    if (j < 0 || j >= paradas.length) return
    const ids = paradas.map((p) => p.id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    setOrden(ids)
  }

  async function ordenarAuto() {
    setAviso(null)
    setBuscando(true)
    try {
      const puntos: Record<string, Punto> = {}
      const sinUbicar: string[] = []
      for (const p of elegidas) {
        const pt = p.punto ?? (await geocodificar(p.direccion))
        if (pt) puntos[p.id] = pt
        else sinUbicar.push(p.direccion)
      }
      const origen = await posicionActual()
      if (origen) setInicio(origen)
      const ordenadas = ordenarPorCercania(elegidas.filter((p) => puntos[p.id]), puntos, origen)
      const resto = paradas.filter((p) => !ordenadas.some((o) => o.id === p.id))
      setOrden([...ordenadas, ...resto].map((p) => p.id))
      let t = origen
        ? 'Ordenadas por cercanía desde tu ubicación actual (distancia en línea recta, aproximada).'
        : 'Ordenadas por cercanía desde la primera parada (no se pudo usar tu ubicación).'
      if (sinUbicar.length > 0) t += ` No se pudo ubicar: ${sinUbicar.join(', ')}. Quedaron al final, ordenalas a mano.`
      setAviso(t)
    } catch (e) {
      setAviso(mensaje(e))
    } finally {
      setBuscando(false)
    }
  }

  return (
    <section>
      <h2 className="mb-1 mt-5 font-semibold">Conectar ruta</h2>
      <p className="text-sm text-slate-500">
        Retiros pendientes y limpiezas que toca hacer. Se ordenan y se abren juntos en Google Maps.
      </p>
      {base.length > 0 && (
        <p className="mt-1 text-sm">
          <b>{cantRetiros}</b> {cantRetiros === 1 ? 'parada de retiro' : 'paradas de retiro'} ·{' '}
          <b>{cantLimpiezas}</b> {cantLimpiezas === 1 ? 'parada de limpieza' : 'paradas de limpieza'}
        </p>
      )}

      {paradas.length === 0 && <p className="mt-4 text-sm text-slate-500">No hay retiros ni limpiezas pendientes.</p>}

      {paradas.map((p, i) => (
        <div key={p.id} className={`${ui.caja} flex items-center gap-2 border-l-8 ${p.tipo === 'retiro' ? 'border-l-red-600' : 'border-l-amber-500'}`}>
          <input type="checkbox" className="h-5 w-5" checked={!quitadas[p.id]}
            onChange={(e) => setQuitadas({ ...quitadas, [p.id]: !e.target.checked })} aria-label="Incluir parada" />
          <div className="min-w-0 flex-1">
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${p.tipo === 'retiro' ? pill.rojo : pill.amarillo}`}>
              {p.tipo === 'retiro' ? 'RETIRO' : 'LIMPIEZA'}
            </span>
            {p.detalle && <span className="ml-2 text-xs font-semibold text-amber-700 dark:text-amber-400">{p.detalle}</span>}
            <b className="mt-1 block truncate">{i + 1}. 📍 {p.direccion}{p.punto ? ' · GPS' : ''}</b>
            <span className="text-sm text-slate-500">{p.cliente} · Tel. {p.telefono} · {p.cantidad} {p.cantidad === 1 ? 'baño' : 'baños'}</span>
            {p.nota && <span className="block truncate text-sm text-slate-500">Obs: {p.nota}</span>}
          </div>
          <button aria-label="Subir" onClick={() => mover(i, -1)} className="rounded-lg border border-slate-300 p-1.5 dark:border-slate-700">
            <Icono n="arriba" />
          </button>
          <button aria-label="Bajar" onClick={() => mover(i, 1)} className="rounded-lg border border-slate-300 p-1.5 dark:border-slate-700">
            <Icono n="abajo" />
          </button>
        </div>
      ))}

      {paradas.length > 1 && (
        <button className={ui.secundario} disabled={buscando || elegidas.length < 2} onClick={ordenarAuto}>
          {buscando ? 'Ubicando direcciones…' : 'Ordenar por cercanía'}
        </button>
      )}
      {aviso && <p className="mt-3 rounded-lg bg-slate-200 p-3 text-sm dark:bg-slate-900">{aviso}</p>}

      {paradas.length > 0 && (
        <div className={ui.caja}>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-5 w-5" checked={volver} onChange={(e) => setVolver(e.target.checked)} />
            <span>Terminar en mi ubicación actual (volver)</span>
          </label>
          <p className="mt-1 text-sm text-slate-500">
            {ubicando
              ? 'Obteniendo tu ubicación…'
              : !inicio
                ? 'No se pudo obtener tu ubicación: activá el permiso de ubicación para este sitio. Sin eso la ruta no incluye el regreso.'
                : volver
                  ? 'La ruta sale de tu ubicación actual, pasa por todas las paradas y vuelve al mismo punto.'
                  : 'La ruta sale de tu ubicación actual y termina en la última parada.'}
          </p>
          <button className={ui.secundario} disabled={ubicando} onClick={() => void actualizarUbicacion()}>
            Actualizar mi ubicación
          </button>
        </div>
      )}

      {elegidas.length > 0 &&
        enlaces.map((u, i) => (
          <a key={u} href={u} target="_blank" rel="noopener noreferrer"
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 p-3 text-center font-semibold text-white">
            <Icono n="ruta" />
            {enlaces.length === 1 ? 'Abrir en Google Maps' : `Abrir tramo ${i + 1} de ${enlaces.length}`}
          </a>
        ))}
      {enlaces.length > 1 && (
        <p className="mt-2 text-xs text-slate-500">Google Maps admite hasta 9 paradas por enlace, por eso la ruta se divide en tramos.</p>
      )}
    </section>
  )
}
