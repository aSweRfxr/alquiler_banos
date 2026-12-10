import type { ReactNode } from 'react'
import { Icono } from './Icons'

// Estructura en dos partes: el encabezado (título + X roja) queda fijo arriba y NUNCA tapa contenido;
// solo el cuerpo se desplaza por debajo.
export default function Sheet({ titulo, onClose, children }: { titulo: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={onClose}>
      <div
        className="flex max-h-[92%] w-full max-w-xl flex-col rounded-t-3xl bg-slate-100 dark:bg-slate-950"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="min-w-0 break-words text-lg font-bold">{titulo}</h2>
          <button onClick={onClose} aria-label="Cerrar"
            className="shrink-0 rounded-xl bg-red-600 p-2.5 text-white shadow-md active:bg-red-700">
            <Icono n="cerrar" className="h-6 w-6" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-10 pt-3">{children}</div>
      </div>
    </div>
  )
}
