import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

type Inventario = { total: number; maintenance: number; rented: number; available: number }

const campo = 'w-full rounded-xl border border-slate-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900'

export default function Dashboard() {
  const [inv, setInv] = useState<Inventario | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [total, setTotal] = useState('')
  const [mant, setMant] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [guardando, setGuardando] = useState(false)

  const cargar = useCallback(async () => {
    setError(null)
    const leer = () => supabase.from('inventory').select('total,maintenance,rented,available').maybeSingle()
    let q = await leer()
    if (!q.error && !q.data) {
      // Primer ingreso: crea la configuración inicial (0 baños).
      const r = await supabase.rpc('set_inventory', { p_total: 0, p_maint: 0 })
      if (r.error) return setError(r.error.message)
      q = await leer()
    }
    if (q.error) return setError(q.error.message)
    const datos = q.data as Inventario
    setInv(datos)
    setTotal(String(datos.total))
    setMant(String(datos.maintenance))
  }, [])

  useEffect(() => {
    void cargar()
  }, [cargar])

  async function guardar() {
    setError(null)
    const t = Number(total)
    const m = Number(mant)
    if (!Number.isInteger(t) || !Number.isInteger(m)) return setError('Ingresá números enteros.')
    setGuardando(true)
    const { error } = await supabase.rpc('set_inventory', { p_total: t, p_maint: m })
    setGuardando(false)
    if (error) return setError(error.message)
    setAbierto(false)
    await cargar()
  }

  const tarjetas = inv
    ? [
        { t: 'Total de baños', v: inv.total, c: '' },
        { t: 'Disponibles', v: inv.available, c: 'text-green-600 dark:text-green-400' },
        { t: 'Alquilados', v: inv.rented, c: 'text-teal-700 dark:text-teal-300' },
        { t: 'En mantenimiento', v: inv.maintenance, c: 'text-amber-600 dark:text-amber-400' }
      ]
    : []

  return (
    <main className="mx-auto max-w-xl p-4 pb-24">
      <header className="flex items-center justify-between py-2">
        <h1 className="text-xl font-bold">🚽 Baños Móviles</h1>
        <div className="flex gap-2">
          <button onClick={() => setAbierto(!abierto)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700">
            Ajustes
          </button>
          <button onClick={() => supabase.auth.signOut()} className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700">
            Salir
          </button>
        </div>
      </header>

      {error && <p className="my-3 rounded-lg bg-red-100 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}

      <section className="mt-2 grid grid-cols-2 gap-3">
        {tarjetas.map((k) => (
          <div key={k.t} className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <b className={`block text-3xl ${k.c}`}>{k.v}</b>
            <span className="text-sm text-slate-500">{k.t}</span>
          </div>
        ))}
      </section>

      {abierto && (
        <section className="mt-4 space-y-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-semibold">Inventario</h2>
          <label className="block text-xs text-slate-500">Total de baños del negocio</label>
          <input className={campo} type="number" inputMode="numeric" min={0} value={total} onChange={(e) => setTotal(e.target.value)} />
          <label className="block text-xs text-slate-500">Baños en mantenimiento</label>
          <input className={campo} type="number" inputMode="numeric" min={0} value={mant} onChange={(e) => setMant(e.target.value)} />
          <p className="text-xs text-slate-500">Disponibles = total − mantenimiento − alquilados.</p>
          <button onClick={guardar} disabled={guardando} className="w-full rounded-xl bg-teal-700 p-3 font-semibold text-white disabled:opacity-60">
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </section>
      )}

      <p className="mt-6 rounded-xl bg-slate-200 p-3 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-400">
        Conectado a Supabase. Próxima etapa: alquileres, clientes y pagos.
      </p>
    </main>
  )
}
