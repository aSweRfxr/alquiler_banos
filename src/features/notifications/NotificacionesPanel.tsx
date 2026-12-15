import { useCallback, useEffect, useState } from 'react'
import { Icono } from '../../components/Icons'
import { ui } from '../../components/ui'
import { mensaje } from '../../lib/format'
import { activarPush, desactivarPush, estadoPush, probarLocal } from './push'
import type { EstadoPush } from './push'

const textos: Record<EstadoPush, string> = {
  'no-soportado':
    'Este navegador no admite notificaciones. En iPhone, instalá la app desde Safari (Compartir → Agregar a pantalla de inicio) y abrila desde el ícono.',
  'sin-clave': 'Falta configurar la clave de notificaciones (VAPID) en la aplicación.',
  bloqueado: 'Las notificaciones están bloqueadas. Activalas en los permisos del navegador o del teléfono para este sitio.',
  inactivo: 'Recibí avisos a las 7:00 por vencimientos (2 días, 1 día y el mismo día) y por limpiezas (el día anterior y el mismo día).',
  activo: 'Notificaciones activadas en este dispositivo. Llegan a las 7:00 (hora de Argentina).'
}

export default function NotificacionesPanel() {
  const [estado, setEstado] = useState<EstadoPush | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const refrescar = useCallback(async () => setEstado(await estadoPush()), [])
  useEffect(() => {
    void refrescar()
  }, [refrescar])

  async function correr(fn: () => Promise<void>) {
    setError(null)
    setOcupado(true)
    try {
      await fn()
      await refrescar()
    } catch (e) {
      setError(mensaje(e))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className={ui.caja}>
      <b className="flex items-center gap-2"><Icono n="campana" /> Notificaciones</b>
      <p className="mt-1 text-sm text-slate-500">{estado ? textos[estado] : 'Verificando…'}</p>
      {error && <p className={ui.error}>{error}</p>}
      {estado === 'inactivo' && (
        <button className={ui.primario} disabled={ocupado} onClick={() => void correr(activarPush)}>Activar notificaciones</button>
      )}
      {estado === 'activo' && (
        <>
          <button className={ui.secundario} disabled={ocupado} onClick={() => void correr(probarLocal)}>Enviar notificación de prueba</button>
          <button className={ui.secundario} disabled={ocupado} onClick={() => void correr(desactivarPush)}>Desactivar</button>
        </>
      )}
    </div>
  )
}
