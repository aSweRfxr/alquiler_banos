import { useState } from 'react'
import Sheet from '../../components/Sheet'
import { ui } from '../../components/ui'
import { marcarLimpieza } from '../../lib/api'
import { fecha, hoyISO, mensaje } from '../../lib/format'
import type { Inventario, TareaLimpieza } from '../../lib/types'

const baños = (n: number) => `${n} ${n === 1 ? 'baño' : 'baños'}`

export default function MaintenanceSheet({ inv, tareas, onClose, onCambio }: {
  inv: Inventario | null
  tareas: TareaLimpieza[]
  onClose: () => void
  onCambio: () => Promise<void>
}) {
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState('')

  const ahora = tareas.filter((t) => t.days_late >= 0)
  const proximas = tareas.filter((t) => t.days_late < 0)

  async function hecha(rentalId: string) {
    setError(null)
    setOcupado(rentalId)
    try {
      await marcarLimpieza(rentalId, hoyISO())
      await onCambio()
    } catch (e) {
      setError(mensaje(e))
    } finally {
      setOcupado('')
    }
  }

  const detalle = (t: TareaLimpieza) => (
    <>
      <div className="flex items-center justify-between gap-2">
        <b>Pedido N.º {t.order_no} · {t.full_name}</b>
        <span className="whitespace-nowrap text-sm font-semibold">{baños(t.on_site)}</span>
      </div>
      <p className="text-sm text-slate-500">Tel. {t.phone}</p>
      {t.locations.map((l, i) => (
        <p key={i} className="text-sm">📍 {l.address} · {baños(l.qty)}</p>
      ))}
    </>
  )

  return (
    <Sheet titulo="En mantenimiento" onClose={onClose}>
      <div className={ui.caja}>
        <div className="flex justify-between"><span>Total en mantenimiento</span><b>{inv?.maintenance ?? 0}</b></div>
        <div className="flex justify-between text-sm text-slate-500"><span>Mantenimiento manual (Ajustes)</span><span>{inv?.manual_maintenance ?? 0}</span></div>
        <div className="flex justify-between text-sm text-slate-500"><span>En limpieza interna</span><span>{inv?.cleaning ?? 0}</span></div>
      </div>
      {error && <p className={ui.error}>{error}</p>}

      <h3 className="mb-1 mt-5 font-semibold">Para limpiar ahora</h3>
      {ahora.length === 0 && <p className="text-sm text-slate-500">No hay limpiezas pendientes.</p>}
      {ahora.map((t) => (
        <div key={t.rental_id} className={`${ui.caja} border-l-8 border-l-amber-500`}>
          {detalle(t)}
          <p className="mt-1 text-sm font-semibold text-amber-600 dark:text-amber-400">
            {t.days_late === 0 ? 'Toca hoy' : `Atrasada ${t.days_late} ${t.days_late === 1 ? 'día' : 'días'}`}
            {t.pending_due > 1 ? ` · ${t.pending_due} limpiezas acumuladas` : ''}
          </p>
          <button className={ui.primario} disabled={ocupado === t.rental_id} onClick={() => void hecha(t.rental_id)}>
            {ocupado === t.rental_id ? 'Guardando…' : 'Marcar limpieza hecha'}
          </button>
        </div>
      ))}

      {proximas.length > 0 && <h3 className="mb-1 mt-5 font-semibold">Próximas limpiezas</h3>}
      {proximas.map((t) => (
        <div key={t.rental_id} className={ui.caja}>
          {detalle(t)}
          <p className="mt-1 text-sm text-slate-500">
            {fecha(t.next_due)} · en {-t.days_late} {-t.days_late === 1 ? 'día' : 'días'}
          </p>
        </div>
      ))}
    </Sheet>
  )
}
