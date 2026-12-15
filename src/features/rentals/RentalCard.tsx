import type { Alquiler } from '../../lib/types'
import { fecha, money, semaforo, textoVence } from '../../lib/format'
import { borde, pill } from '../../components/ui'

export default function RentalCard({ a, onClick }: { a: Alquiler; onClick: () => void }) {
  const activo = a.status === 'activo'
  const s = semaforo(a.days_left)
  return (
    <button onClick={onClick}
      className={`mt-3 block w-full rounded-2xl border border-l-8 border-slate-200 bg-white p-3 text-left dark:border-slate-800 dark:bg-slate-900 ${
        activo ? borde[s] : 'border-l-slate-400'
      }`}>
      <div className="flex items-center justify-between gap-2">
        <b>{a.full_name} <span className="font-normal text-slate-500">· N.º {a.order_no}</span></b>
        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${activo ? pill[s] : pill.gris}`}>
          {activo ? textoVence(a.days_left) : 'Finalizado'}
        </span>
      </div>
      <p className="mt-1 text-sm text-slate-500">Tel. {a.phone}</p>
      <p className="text-sm text-slate-500">
        📍 {a.locations.map((l) => `${l.address} (${activo ? l.qty_rented - l.qty_picked_up : l.qty_rented})`).join(' · ')}
      </p>
      {a.notes && <p className="mt-1 truncate text-sm text-slate-500">Obs: {a.notes}</p>}
      {activo && a.cleaning_due && (
        <p className="mt-1 text-xs font-semibold text-amber-600 dark:text-amber-400">Limpieza pendiente</p>
      )}
      <div className="mt-2 flex items-center justify-between text-sm">
        <span className="text-slate-500">
          {activo ? a.on_site : a.total_qty} baños · {fecha(a.start_date)} → {fecha(a.end_date)}
        </span>
        <b className={a.balance > 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}>
          {a.balance > 0 ? `Debe ${money(a.balance)}` : 'Pagado'}
        </b>
      </div>
    </button>
  )
}
