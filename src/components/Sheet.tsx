import type { ReactNode } from 'react'
import { Icono } from './Icons'

export default function Sheet({ titulo, onClose, children }: { titulo: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={onClose}>
      <div
        className="max-h-[92%] w-full max-w-xl overflow-auto rounded-t-3xl bg-slate-100 p-4 pb-10 dark:bg-slate-950"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Encabezado fijo: la X roja te acompaña mientras bajás */}
        <div className="sticky top-0 z-10 -mx-4 -mt-4 mb-1 flex items-center justify-between bg-slate-100 px-4 py-3 dark:bg-slate-950">
          <h2 className="text-lg font-bold">{titulo}</h2>
          <button onClick={onClose} aria-label="Cerrar"
            className="rounded-xl bg-red-600 p-2.5 text-white shadow-md active:bg-red-700">
            <Icono n="cerrar" className="h-6 w-6" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
