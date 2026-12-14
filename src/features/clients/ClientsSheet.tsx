import { useEffect, useState } from 'react'
import Sheet from '../../components/Sheet'
import { ui } from '../../components/ui'
import { eliminarCliente, listarClientes } from '../../lib/api'
import { mensaje, money } from '../../lib/format'
import type { Alquiler, Cliente } from '../../lib/types'

export default function ClientsSheet({ lista, onClose, onCambio }: {
  lista: Alquiler[]
  onClose: () => void
  onCambio: () => Promise<void>
}) {
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState('')

  async function cargar() {
    try {
      const l = await listarClientes()
      setClientes(l.filter((c) => !c.archived))
    } catch (e) {
      setError(mensaje(e))
    }
  }
  useEffect(() => {
    void cargar()
  }, [])

  async function eliminar(c: Cliente) {
    const ok = window.confirm(
      `¿Eliminar a ${c.full_name}?\n\nSale de la lista de clientes. Sus alquileres anteriores y pagos se conservan en el Historial y en Facturado.`
    )
    if (!ok) return
    setError(null)
    setOcupado(c.id)
    try {
      await eliminarCliente(c.id)
      await cargar()
      await onCambio()
    } catch (e) {
      setError(mensaje(e))
    } finally {
      setOcupado('')
    }
  }

  const t = q.trim().toLowerCase()
  const visibles = clientes.filter((c) => !t || c.full_name.toLowerCase().includes(t) || c.phone.includes(t))

  return (
    <Sheet titulo="Clientes" onClose={onClose}>
      <input className={`${ui.campo} mt-1`} placeholder="Buscar por nombre o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <p className={ui.error}>{error}</p>}
      {visibles.length === 0 && <p className="mt-4 text-sm text-slate-500">No hay clientes para mostrar.</p>}
      {visibles.map((c) => {
        const suyos = lista.filter((a) => a.client_id === c.id)
        const activos = suyos.filter((a) => a.status === 'activo').length
        const debe = suyos.reduce((s, a) => s + (a.balance > 0 ? Number(a.balance) : 0), 0)
        return (
          <div key={c.id} className={ui.caja}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <b className="block truncate">{c.full_name}</b>
                <span className="text-sm text-slate-500">Tel. {c.phone}</span>
                <span className="block text-sm text-slate-500">
                  {suyos.length} {suyos.length === 1 ? 'alquiler' : 'alquileres'}
                  {activos > 0 ? ` · ${activos} activo${activos === 1 ? '' : 's'}` : ''}
                </span>
                {debe > 0 && <span className="text-sm font-semibold text-red-600 dark:text-red-400">Debe {money(debe)}</span>}
              </div>
              <button disabled={activos > 0 || ocupado === c.id} onClick={() => void eliminar(c)}
                className="shrink-0 rounded-xl bg-red-100 px-3 py-2 text-sm font-semibold text-red-700 disabled:opacity-40 dark:bg-red-950 dark:text-red-300">
                Eliminar
              </button>
            </div>
            {activos > 0 && <p className="mt-1 text-xs text-slate-500">Tiene alquileres activos: primero registrá el retiro.</p>}
          </div>
        )
      })}
    </Sheet>
  )
}
