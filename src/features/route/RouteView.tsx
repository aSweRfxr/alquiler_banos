import { useEffect, useMemo, useState } from 'react'
import { Icono } from '../../components/Icons'
import { ui } from '../../components/ui'
import { mensaje } from '../../lib/format'
import { enlacesMaps, geocodificar, ordenarPorCercania, posicionActual } from '../../lib/geo'
import type { Punto } from '../../lib/geo'
import type { Alquiler } from '../../lib/types'

type Parada = { id: string; direccion: string; cliente: string; telefono: string; cantidad: number }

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

  const base = useMemo<Parada[]>(
    () =>
      lista
        .filter((a) => a.status === 'activo' && a.days_left <= 0 && a.on_site > 0)
        .flatMap((a) =>
          a.locations
            .filter((l) => l.qty_rented > l.qty_picked_up)
            .map((l) => ({ id: l.id, direccion: l.address, cliente: a.full_name, telefono: a.phone, cantidad: l.qty_rented - l.qty_picked_up }))
        ),
    [lista]
  )

  const paradas = useMemo(() => {
    const pos = new Map(orden.map((k, i) => [k, i] as [string, number]))
    return [...base].sort((a, b) => (pos.get(a.id) ?? 1e6) - (pos.get(b.id) ?? 1e6))
  }, [base, orden])

  const elegidas = paradas.filter((p) => !quitadas[p.id])
  const enlaces = enlacesMaps(elegidas.map((p) => p.direccion), inicio, volver)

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
        const pt = await geocodificar(p.direccion)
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
      <p className="text-sm text-slate-500">Alquileres vencidos con baños pendientes de retiro.</p>

      {paradas.length === 0 && <p className="mt-4 text-sm text-slate-500">No hay retiros pendientes.</p>}

      {paradas.map((p, i) => (
        <div key={p.id} className={`${ui.caja} flex items-center gap-2`}>
          <input type="checkbox" className="h-5 w-5" checked={!quitadas[p.id]}
            onChange={(e) => setQuitadas({ ...quitadas, [p.id]: !e.target.checked })} aria-label="Incluir parada" />
          <div className="min-w-0 flex-1">
            <b className="block truncate">{i + 1}. 📍 {p.direccion}</b>
            <span className="text-sm text-slate-500">{p.cliente} · Tel. {p.telefono} · {p.cantidad} {p.cantidad === 1 ? 'baño' : 'baños'}</span>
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
