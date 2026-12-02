import type { ReactNode } from 'react'
import { Icono } from './Icons'

export default function Sheet({ titulo, onClose, children }: { titulo: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={onClose}>
      <div
        className="max-h-[92%] w-full max-w-xl overflow-auto rounded-t-3xl bg-slate-100 p-4 pb-10 dark:bg-slate-950"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{titulo}</h2>
          <button onClick={onClose} aria-label="Cerrar"
            className="rounded-xl border border-slate-300 p-2 dark:border-slate-700">
            <Icono n="cerrar" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
