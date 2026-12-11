import { useEffect, useState } from 'react'
import { ui } from '../../components/ui'
import { listarFacturacion } from '../../lib/api'
import { hoyISO, mensaje, money } from '../../lib/format'
import type { FilaFacturacion } from '../../lib/types'

const nombreMes = (m: string) =>
  new Date(`${m.slice(0, 7)}-01T00:00:00`).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })

const suma = (l: FilaFacturacion[], k: 'billed' | 'collected') => l.reduce((t, f) => t + Number(f[k]), 0)

export default function BillingView() {
  const [filas, setFilas] = useState<FilaFacturacion[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    listarFacturacion()
      .then(setFilas)
      .catch((e) => setError(mensaje(e)))
      .finally(() => setCargando(false))
  }, [])

  const mesActual = hoyISO().slice(0, 7) + '-01'
  const vacia: FilaFacturacion = { month: mesActual, billed: 0, rentals: 0, bathrooms: 0, collected: 0, pending: 0 }
  const actual = filas.find((f) => f.month === mesActual) ?? vacia
  const anteriores = filas.filter((f) => f.month < mesActual)
  const delAnio = filas.filter((f) => f.month.startsWith(mesActual.slice(0, 4)) && f.month <= mesActual)
  const maximo = Math.max(1, ...anteriores.map((f) => Number(f.billed)))

  return (
    <section>
      <h2 className="mb-1 mt-5 font-semibold">Facturación</h2>
      {error && <p className={ui.error}>{error}</p>}
      {cargando && <p className="text-sm text-slate-500">Cargando…</p>}

      {!cargando && !error && (
        <>
          <div className="mt-3 rounded-2xl bg-teal-700 p-4 text-white">
            <p className="text-sm capitalize opacity-90">{nombreMes(mesActual)} · hasta hoy</p>
            <b className="block text-3xl">{money(actual.billed)}</b>
            <p className="text-sm opacity-90">facturado</p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div><span className="block opacity-80">Cobrado</span><b>{money(actual.collected)}</b></div>
              <div><span className="block opacity-80">Pendiente de cobro</span><b>{money(actual.pending)}</b></div>
            </div>
            <p className="mt-3 text-sm opacity-90">
              {actual.rentals} {actual.rentals === 1 ? 'alquiler' : 'alquileres'} · {actual.bathrooms} {actual.bathrooms === 1 ? 'baño' : 'baños'}
            </p>
          </div>

          <div className={`${ui.caja} flex justify-between text-sm`}>
            <span>Acumulado {mesActual.slice(0, 4)}</span>
            <span><b>{money(suma(delAnio, 'billed'))}</b> facturado · <b>{money(suma(delAnio, 'collected'))}</b> cobrado</span>
          </div>

          <h3 className="mb-1 mt-5 font-semibold">Meses anteriores</h3>
          {anteriores.length === 0 && <p className="text-sm text-slate-500">Todavía no hay meses anteriores registrados.</p>}
          {anteriores.map((f) => (
            <div key={f.month} className={ui.caja}>
              <div className="flex items-center justify-between">
                <b className="capitalize">{nombreMes(f.month)}</b>
                <b>{money(f.billed)}</b>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div className="h-full rounded-full bg-teal-600" style={{ width: `${(Number(f.billed) / maximo) * 100}%` }} />
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
                <div><span className="block text-xs text-slate-500">Cobrado</span>{money(f.collected)}</div>
                <div>
                  <span className="block text-xs text-slate-500">Pendiente</span>
                  <span className={Number(f.pending) > 0 ? 'font-semibold text-red-600 dark:text-red-400' : ''}>{money(f.pending)}</span>
                </div>
                <div><span className="block text-xs text-slate-500">Alquileres</span>{f.rentals}</div>
              </div>
            </div>
          ))}

          <p className="mt-4 text-xs text-slate-500">
            Facturado: suma de los precios de los alquileres que inician en el mes. Cobrado: pagos recibidos en el mes,
            aunque sean de alquileres de meses anteriores. Pendiente: lo que todavía se debe de los alquileres de ese mes.
          </p>
        </>
      )}
    </section>
  )
}
