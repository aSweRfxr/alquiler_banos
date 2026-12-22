import { useEffect, useState } from 'react'
import Sheet from '../../components/Sheet'
import { ui } from '../../components/ui'
import { listarCalendarioLimpiezas, marcarLimpieza } from '../../lib/api'
import { fecha, hoyISO, mensaje, sumarDias } from '../../lib/format'
import type { Inventario, LimpiezaDia, TareaLimpieza } from '../../lib/types'

const baños = (n: number) => `${n} ${n === 1 ? 'baño' : 'baños'}`
const LETRAS = ['L', 'M', 'M', 'J', 'V']
const NOMBRES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']
const unir = (n: string[]) => (n.length <= 1 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`)

export default function MaintenanceSheet({ inv, tareas, onClose, onCambio }: {
  inv: Inventario | null
  tareas: TareaLimpieza[]
  onClose: () => void
  onCambio: () => Promise<void>
}) {
  // Semana de lunes a viernes. Sábado y domingo muestran la semana que viene.
  const hoy = hoyISO()
  const dow = new Date(`${hoy}T00:00:00`).getDay()
  const lunes = sumarDias(hoy, dow === 0 ? 1 : dow === 6 ? 2 : 1 - dow)
  const dias = [0, 1, 2, 3, 4].map((i) => sumarDias(lunes, i))

  const [sel, setSel] = useState(Math.max(0, dias.indexOf(hoy)))
  const [semana, setSemana] = useState<LimpiezaDia[]>([])
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState('')

  async function cargarSemana() {
    try {
      setSemana(await listarCalendarioLimpiezas(dias[0], dias[4]))
    } catch (e) {
      setError(mensaje(e))
    }
  }
  useEffect(() => {
    void cargarSemana()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function hecha(rentalId: string) {
    setError(null)
    setOcupado(rentalId)
    try {
      await marcarLimpieza(rentalId, hoyISO())
      await onCambio()
      await cargarSemana()
    } catch (e) {
      setError(mensaje(e))
    } finally {
      setOcupado('')
    }
  }

  const delDia = (i: number) => semana.filter((s) => s.due_date === dias[i])
  const ahora = tareas.filter((t) => t.days_late >= 0)
  const listaDia = delDia(sel)
  const bañosDia = listaDia.reduce((s, c) => s + c.on_site, 0)

  const estado = (c: LimpiezaDia) =>
    c.done_on
      ? { txt: 'Hecha ✓', cls: 'text-green-600 dark:text-green-400' }
      : c.due_date < hoy
        ? { txt: 'Atrasada', cls: 'text-red-600 dark:text-red-400' }
        : c.due_date === hoy
          ? { txt: 'Toca hoy', cls: 'text-amber-600 dark:text-amber-400' }
          : { txt: 'Pendiente', cls: 'text-slate-500' }

  return (
    <Sheet titulo="En mantenimiento" onClose={onClose}>
      <div className={ui.caja}>
        <div className="flex justify-between"><span>Total en mantenimiento</span><b>{inv?.maintenance ?? 0}</b></div>
        <div className="flex justify-between text-sm text-slate-500"><span>Mantenimiento manual (Ajustes)</span><span>{inv?.manual_maintenance ?? 0}</span></div>
        <div className="flex justify-between text-sm text-slate-500"><span>En limpieza interna</span><span>{inv?.cleaning ?? 0}</span></div>
      </div>
      {error && <p className={ui.error}>{error}</p>}

      <h3 className="mb-2 mt-5 font-semibold">Limpiezas de la semana</h3>
      <div className="grid grid-cols-5 gap-2">
        {dias.map((d, i) => {
          const n = delDia(i).length
          const activo = i === sel
          return (
            <button key={d} aria-label={`${NOMBRES[i]} ${fecha(d).slice(0, 5)}`} onClick={() => setSel(i)}
              className={`relative rounded-xl border py-2.5 text-lg font-bold ${
                activo ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
              } ${d === hoy && !activo ? 'ring-2 ring-teal-400' : ''}`}>
              {LETRAS[i]}
              <span className="block text-xs font-normal">{fecha(d).slice(0, 2)}</span>
              {n > 0 && (
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-xs font-bold text-white">
                  {n}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className={ui.caja}>
        <b>{NOMBRES[sel]} {fecha(dias[sel]).slice(0, 5)}</b>
        <span className="text-sm text-slate-500">
          {' '}· {listaDia.length} {listaDia.length === 1 ? 'limpieza' : 'limpiezas'} · {baños(bañosDia)}
        </span>
        {listaDia.length === 0 && <p className="mt-1 text-sm text-slate-500">Sin limpiezas este día.</p>}
        {listaDia.map((c) => {
          const e = estado(c)
          return (
            <div key={c.cleaning_id} className="mt-2 border-t border-slate-200 pt-2 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <b>Pedido N.º {c.order_no} · {c.full_name}</b>
                <span className="whitespace-nowrap text-sm font-semibold">{baños(c.on_site)}</span>
              </div>
              {c.locations.map((l, k) => (
                <p key={k} className="text-sm">📍 {l.address} · {baños(l.qty)}</p>
              ))}
              <p className={`text-sm font-semibold ${e.cls}`}>{e.txt}</p>
            </div>
          )
        })}
      </div>

      <div className={ui.caja}>
        <b>Resumen de la semana</b>
        {dias.map((d, i) => {
          const nombres = [...new Set(delDia(i).map((c) => c.full_name))]
          return (
            <p key={d} className="text-sm">
              <b>{LETRAS[i]}:</b> {nombres.length > 0 ? unir(nombres) : <span className="text-slate-500">sin limpiezas</span>}
            </p>
          )
        })}
      </div>

      <h3 className="mb-1 mt-5 font-semibold">Para limpiar ahora</h3>
      {ahora.length === 0 && <p className="text-sm text-slate-500">No hay limpiezas pendientes.</p>}
      {ahora.map((t) => (
        <div key={t.rental_id} className={`${ui.caja} border-l-8 border-l-amber-500`}>
          <div className="flex items-center justify-between gap-2">
            <b>Pedido N.º {t.order_no} · {t.full_name}</b>
            <span className="whitespace-nowrap text-sm font-semibold">{baños(t.on_site)}</span>
          </div>
          <p className="text-sm text-slate-500">Tel. {t.phone}</p>
          {t.locations.map((l, i) => (
            <p key={i} className="text-sm">📍 {l.address} · {baños(l.qty)}</p>
          ))}
          <p className="mt-1 text-sm font-semibold text-amber-600 dark:text-amber-400">
            {t.days_late === 0 ? 'Toca hoy' : `Atrasada ${t.days_late} ${t.days_late === 1 ? 'día' : 'días'}`}
            {t.pending_due > 1 ? ` · ${t.pending_due} limpiezas acumuladas` : ''}
          </p>
          <button className={ui.primario} disabled={ocupado === t.rental_id} onClick={() => void hecha(t.rental_id)}>
            {ocupado === t.rental_id ? 'Guardando…' : 'Marcar limpieza hecha'}
          </button>
        </div>
      ))}
    </Sheet>
  )
}
