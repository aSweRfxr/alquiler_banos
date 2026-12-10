import { useState } from 'react'
import Sheet from '../../components/Sheet'
import { ui } from '../../components/ui'
import { guardarInventario } from '../../lib/api'
import { mensaje } from '../../lib/format'
import NotificacionesPanel from '../notifications/NotificacionesPanel'
import type { Inventario } from '../../lib/types'

export default function SettingsSheet({ inv, onClose, onGuardado }: {
  inv: Inventario | null
  onClose: () => void
  onGuardado: () => Promise<void>
}) {
  const [total, setTotal] = useState(String(inv?.total ?? 0))
  const [mant, setMant] = useState(String(inv?.manual_maintenance ?? 0))
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function guardar() {
    setError(null)
    const t = Number(total)
    const m = Number(mant)
    if (!Number.isInteger(t) || !Number.isInteger(m)) return setError('Ingresá números enteros.')
    setOcupado(true)
    try {
      await guardarInventario(t, m)
      await onGuardado()
    } catch (e) {
      setError(mensaje(e))
      setOcupado(false)
    }
  }

  return (
    <Sheet titulo="Ajustes" onClose={onClose}>
      <label className={ui.etiqueta}>Total de baños del negocio</label>
      <input className={ui.campo} type="number" inputMode="numeric" min={0} value={total} onChange={(e) => setTotal(e.target.value)} />
      <label className={ui.etiqueta}>Baños en mantenimiento</label>
      <input className={ui.campo} type="number" inputMode="numeric" min={0} value={mant} onChange={(e) => setMant(e.target.value)} />
      <p className="mt-2 text-xs text-slate-500">Acá va el mantenimiento manual (reparaciones). Los baños en limpieza se suman solos al indicador de mantenimiento.</p>
      {error && <p className={ui.error}>{error}</p>}
      <button className={ui.primario} disabled={ocupado} onClick={guardar}>
        {ocupado ? 'Guardando…' : 'Guardar'}
      </button>
      <NotificacionesPanel />
    </Sheet>
  )
}
