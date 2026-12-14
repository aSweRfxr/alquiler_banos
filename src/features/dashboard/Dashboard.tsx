import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { leerInventario, listarAlquileres, listarLimpiezas } from '../../lib/api'
import { mensaje } from '../../lib/format'
import type { Alquiler, Inventario, TareaLimpieza } from '../../lib/types'
import { Icono } from '../../components/Icons'
import { ui } from '../../components/ui'
import MaintenanceSheet from '../maintenance/MaintenanceSheet'
import ClientsSheet from '../clients/ClientsSheet'
import BillingView from '../billing/BillingView'
import RouteView from '../route/RouteView'
import RentalCard from '../rentals/RentalCard'
import NewRentalSheet from '../rentals/NewRentalSheet'
import RentalDetail from '../rentals/RentalDetail'
import SettingsSheet from '../settings/SettingsSheet'

type Panel = null | { t: 'nuevo'; clienteId?: string } | { t: 'detalle'; id: string } | { t: 'ajustes' } | { t: 'mantenimiento' } | { t: 'clientes' }
type Pestana = 'inicio' | 'ruta' | 'facturacion' | 'historial'

export default function Dashboard() {
  const [inv, setInv] = useState<Inventario | null>(null)
  const [lista, setLista] = useState<Alquiler[]>([])
  const [limpiezas, setLimpiezas] = useState<TareaLimpieza[]>([])
  const [error, setError] = useState<string | null>(null)
  const [pestana, setPestana] = useState<Pestana>('inicio')
  const [q, setQ] = useState('')
  const [panel, setPanel] = useState<Panel>(null)

  const recargar = useCallback(async () => {
    try {
      setError(null)
      const [i, l, c] = await Promise.all([leerInventario(), listarAlquileres(), listarLimpiezas()])
      setInv(i)
      setLista(l)
      setLimpiezas(c)
    } catch (e) {
      setError(mensaje(e))
    }
  }, [])

  useEffect(() => {
    void recargar()
  }, [recargar])

  const visibles = useMemo(() => {
    const t = q.trim().toLowerCase()
    const l = lista.filter(
      (a) =>
        (pestana === 'inicio' ? a.status === 'activo' : a.status !== 'activo') &&
        (!t || a.full_name.toLowerCase().includes(t) || a.locations.some((x) => x.address.toLowerCase().includes(t)))
    )
    return pestana === 'historial' ? [...l].sort((x, y) => y.end_date.localeCompare(x.end_date)) : l
  }, [lista, q, pestana])

  const hayDeuda = lista.some((a) => a.status !== 'activo' && a.balance > 0)
  const detId = panel && panel.t === 'detalle' ? panel.id : null
  const detalle = detId ? lista.find((a) => a.id === detId) : undefined

  const kpis: { t: string; v: number; c: string; abre?: boolean; nota?: string }[] = inv
    ? [
        { t: 'Total de baños', v: inv.total, c: '' },
        { t: 'Disponibles', v: inv.available, c: 'text-green-600 dark:text-green-400' },
        { t: 'Alquilados', v: inv.rented, c: 'text-teal-700 dark:text-teal-300' },
        { t: 'En mantenimiento', v: inv.maintenance, c: 'text-amber-600 dark:text-amber-400', abre: true, nota: inv.cleaning > 0 ? `${inv.cleaning} en limpieza · tocá para ver` : 'Tocá para ver detalle' }
      ]
    : []

  const btnNav = (p: Pestana, texto: string) => (
    <button onClick={() => setPestana(p)}
      className={`relative flex flex-1 flex-col items-center py-2 text-xs ${pestana === p ? 'font-bold text-teal-700 dark:text-teal-300' : 'text-slate-500'}`}>
      <span className="relative">
        <Icono n={p} className="h-6 w-6" />
        {p === 'historial' && hayDeuda && (
          <span aria-label="Hay deudas pendientes" className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full bg-orange-500 ring-2 ring-white dark:ring-slate-900" />
        )}
      </span>
      {texto}
    </button>
  )

  return (
    <main className="mx-auto max-w-xl p-4 pb-40">
      <header className="flex items-center justify-between py-2">
        <h1 className="text-xl font-bold">🚽 Baños Móviles</h1>
        <div className="flex gap-2">
          <button aria-label="Clientes" onClick={() => setPanel({ t: 'clientes' })} className="rounded-xl border border-slate-300 p-2 dark:border-slate-700">
            <Icono n="clientes" />
          </button>
          <button aria-label="Ajustes" onClick={() => setPanel({ t: 'ajustes' })} className="rounded-xl border border-slate-300 p-2 dark:border-slate-700">
            <Icono n="ajustes" />
          </button>
          <button aria-label="Salir" onClick={() => supabase.auth.signOut()} className="rounded-xl border border-slate-300 p-2 dark:border-slate-700">
            <Icono n="salir" />
          </button>
        </div>
      </header>

      {error && <p className={ui.error}>{error}</p>}

      {pestana === 'inicio' && (
        <section className="mt-2 grid grid-cols-2 gap-3">
          {kpis.map((k) => {
            const caja = 'rounded-2xl border border-slate-200 bg-white p-3 text-left dark:border-slate-800 dark:bg-slate-900'
            const cuerpo = (
              <>
                <b className={`block text-3xl ${k.c}`}>{k.v}</b>
                <span className="text-sm text-slate-500">{k.t}</span>
                {k.nota && <span className="block text-xs text-amber-600 dark:text-amber-400">{k.nota}</span>}
              </>
            )
            return k.abre ? (
              <button key={k.t} onClick={() => setPanel({ t: 'mantenimiento' })} className={caja}>{cuerpo}</button>
            ) : (
              <div key={k.t} className={caja}>{cuerpo}</div>
            )
          })}
        </section>
      )}

      {pestana === 'ruta' ? (
        <RouteView lista={lista} />
      ) : pestana === 'facturacion' ? (
        <BillingView />
      ) : (
        <>
      <h2 className="mb-2 mt-5 font-semibold">{pestana === 'inicio' ? 'Alquileres activos' : 'Historial'}</h2>
      <div className="relative">
        <Icono n="buscar" className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
        <input className={`${ui.campo} pl-10`} placeholder="Buscar cliente o dirección" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {visibles.map((a) => (
        <RentalCard key={a.id} a={a} onClick={() => setPanel({ t: 'detalle', id: a.id })} />
      ))}
      {visibles.length === 0 && (
        <p className="mt-4 text-sm text-slate-500">
          {pestana === 'inicio' ? 'No hay alquileres activos.' : 'Todavía no hay alquileres anteriores.'}
        </p>
      )}
        </>
      )}

      {pestana === 'inicio' && (
        <button onClick={() => setPanel({ t: 'nuevo' })}
          className="fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mx-auto max-w-xl rounded-xl bg-teal-700 p-3.5 font-semibold text-white shadow-lg">
          <Icono n="mas" className="mr-1 inline h-5 w-5" /> Nuevo alquiler
        </button>
      )}

      <nav className="fixed inset-x-0 bottom-0 flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-slate-800 dark:bg-slate-900">
        {btnNav('inicio', 'Inicio')}
        {btnNav('ruta', 'Ruta')}
        {btnNav('facturacion', 'Facturado')}
        {btnNav('historial', 'Historial')}
      </nav>

      {panel?.t === 'nuevo' && (
        <NewRentalSheet disponibles={inv?.available ?? 0} clienteInicial={panel.clienteId}
          onClose={() => setPanel(null)}
          onCreado={async () => { await recargar(); setPestana('inicio'); setPanel(null) }} />
      )}
      {detalle && (
        <RentalDetail key={detalle.id} a={detalle} onClose={() => setPanel(null)} onCambio={recargar}
          onNuevo={(clienteId) => setPanel({ t: 'nuevo', clienteId })} />
      )}
      {panel?.t === 'ajustes' && (
        <SettingsSheet inv={inv} onClose={() => setPanel(null)} onGuardado={async () => { await recargar(); setPanel(null) }} />
      )}
      {panel?.t === 'clientes' && <ClientsSheet lista={lista} onClose={() => setPanel(null)} onCambio={recargar} />}
      {panel?.t === 'mantenimiento' && (
        <MaintenanceSheet inv={inv} tareas={limpiezas} onClose={() => setPanel(null)} onCambio={recargar} />
      )}
    </main>
  )
}
