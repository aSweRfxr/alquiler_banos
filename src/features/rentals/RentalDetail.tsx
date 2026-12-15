import { useEffect, useState } from 'react'
import Sheet from '../../components/Sheet'
import MapPicker from '../maps/MapPicker'
import { Icono } from '../../components/Icons'
import { pill, ui } from '../../components/ui'
import {
  actualizarPago, agregarLimpieza, editarUbicacion, guardarObservaciones, deshacerLimpieza, eliminarLimpieza, editarAlquiler, eliminarPago, listarLimpiezasDe, marcarLimpieza,
  marcarPagado, registrarPago, registrarRetiro
} from '../../lib/api'
import { fecha, hoyISO, mensaje, money, semaforo, sumarDias, textoVence } from '../../lib/format'
import type { Alquiler, LimpiezaFila, Ubicacion } from '../../lib/types'

type Modo = 'ver' | 'pago' | 'editarPago' | 'retiro' | 'editar' | 'limpieza' | 'ubicacion'

export default function RentalDetail({ a, onClose, onCambio, onNuevo }: {
  a: Alquiler
  onClose: () => void
  onCambio: () => Promise<void>
  onNuevo: (clienteId: string) => void
}) {
  const [modo, setModo] = useState<Modo>('ver')
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [monto, setMonto] = useState('')
  const [fechaPago, setFechaPago] = useState(hoyISO())
  const [pagoId, setPagoId] = useState('')
  const [fechaLimp, setFechaLimp] = useState('')
  const [obs, setObs] = useState(a.notes ?? '')
  const [mapa, setMapa] = useState(false)
  const [ubic, setUbic] = useState<{ id: string; address: string; lat: number | null; lng: number | null }>({
    id: '', address: '', lat: null, lng: null
  })
  const [cant, setCant] = useState<Record<string, string>>({})
  const [ed, setEd] = useState({
    nombre: a.full_name, tel: a.phone, dom: a.address_note ?? '',
    inicio: a.start_date, fin: a.end_date, precio: String(a.total_price)
  })

  const activo = a.status === 'activo'
  const s = semaforo(a.days_left)
  const [limp, setLimp] = useState<LimpiezaFila[]>([])

  async function cargarLimp() {
    try {
      setLimp(await listarLimpiezasDe(a.id))
    } catch {
      /* si falla, la sección queda vacía */
    }
  }
  useEffect(() => {
    void cargarLimp()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.id, a.next_cleaning, a.cleaning_due, a.status, a.start_date, a.end_date])

  const hoy = hoyISO()
  const diasAlquiler = Math.round((new Date(a.end_date).getTime() - new Date(a.start_date).getTime()) / 864e5)
  function estadoLimp(l: LimpiezaFila) {
    if (l.done_on) return { txt: `Hecha el ${fecha(l.done_on)}`, cls: 'text-green-600 dark:text-green-400' }
    if (!activo) return { txt: 'No realizada', cls: 'text-slate-500' }
    if (l.due_date < hoy) return { txt: 'Atrasada', cls: 'text-red-600 dark:text-red-400' }
    if (l.due_date === hoy) return { txt: 'Toca hoy', cls: 'text-amber-600 dark:text-amber-400' }
    return { txt: 'Pendiente', cls: 'text-slate-500' }
  }

  async function ejecutar(fn: () => Promise<unknown>) {
    setError(null)
    setOcupado(true)
    try {
      await fn()
      await onCambio()
      setModo('ver')
    } catch (e) {
      setError(mensaje(e))
    } finally {
      setOcupado(false)
    }
  }

  function ir(m: Modo) {
    setError(null)
    setModo(m)
  }

  function abrirUbicacion(l: Ubicacion) {
    setUbic({ id: l.id, address: l.address, lat: l.lat, lng: l.lng })
    ir('ubicacion')
  }

  function abrirPago(id: string, m: number, f: string) {
    setPagoId(id)
    setMonto(String(m))
    setFechaPago(f)
    ir('editarPago')
  }

  function confirmarRetiro() {
    const items = a.locations
      .map((l) => ({ location_id: l.id, qty: Math.floor(Number(cant[l.id] || 0)) }))
      .filter((i) => i.qty > 0)
    if (items.length === 0) return setError('Indicá al menos un baño retirado.')
    void ejecutar(() => registrarRetiro(a.id, items, hoyISO()))
  }

  const volver = (
    <button className={ui.secundario} onClick={() => ir('ver')}>Volver</button>
  )
  const msg = error && <p className={ui.error}>{error}</p>

  if (modo === 'pago' || modo === 'editarPago') {
    const edit = modo === 'editarPago'
    return (
      <Sheet titulo={edit ? 'Corregir pago' : 'Registrar pago'} onClose={onClose}>
        {!edit && <p className="mt-2 text-sm text-slate-500">Saldo pendiente: {money(a.balance)}</p>}
        <label className={ui.etiqueta}>Importe</label>
        <input className={ui.campo} type="number" inputMode="numeric" value={monto} onChange={(e) => setMonto(e.target.value)} />
        <label className={ui.etiqueta}>Fecha</label>
        <input className={ui.campo} type="date" value={fechaPago} onChange={(e) => setFechaPago(e.target.value)} />
        {msg}
        <button className={ui.primario} disabled={ocupado}
          onClick={() => void ejecutar(() => (edit ? actualizarPago(pagoId, Number(monto), fechaPago) : registrarPago(a.id, Number(monto), fechaPago)))}>
          {edit ? 'Guardar cambios' : 'Guardar pago'}
        </button>
        {edit && (
          <button className={ui.peligro} disabled={ocupado} onClick={() => void ejecutar(() => eliminarPago(pagoId))}>
            Eliminar pago
          </button>
        )}
        {volver}
      </Sheet>
    )
  }

  if (modo === 'ubicacion') {
    return (
      <>
        <Sheet titulo="Editar ubicación" onClose={onClose}>
          <label className={ui.etiqueta}>Dirección</label>
          <input className={ui.campo} placeholder="Calle y número, barrio, referencia…" value={ubic.address}
            onChange={(e) => setUbic({ ...ubic, address: e.target.value })} />
          <label className={ui.etiqueta}>Punto GPS</label>
          <p className="text-sm text-slate-500">
            {ubic.lat !== null && ubic.lng !== null
              ? `Punto marcado ✓ (${ubic.lat.toFixed(5)}, ${ubic.lng.toFixed(5)})`
              : 'Sin punto GPS.'}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button className={ui.secundario} onClick={() => setMapa(true)}>
              {ubic.lat !== null ? 'Cambiar punto' : 'Elegir en el mapa'}
            </button>
            <button className={ui.secundario} disabled={ubic.lat === null}
              onClick={() => setUbic({ ...ubic, lat: null, lng: null })}>
              Quitar punto
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-500">Si tiene dirección y GPS, la ruta usa siempre el punto GPS.</p>
          {msg}
          <button className={ui.primario} disabled={ocupado}
            onClick={() => {
              const dir = ubic.address.trim()
              if (!dir && ubic.lat === null) return setError('Ingresá una dirección o marcá un punto GPS.')
              void ejecutar(() => editarUbicacion(ubic.id, dir || 'Ubicación en el mapa (GPS)', ubic.lat, ubic.lng))
            }}>
            Guardar
          </button>
          {volver}
        </Sheet>
        {mapa && (
          <MapPicker
            inicial={ubic.lat !== null && ubic.lng !== null ? { lat: ubic.lat, lng: ubic.lng } : null}
            direccion={ubic.address}
            onClose={() => setMapa(false)}
            onConfirm={(lat, lng) => {
              setUbic({ ...ubic, lat, lng })
              setMapa(false)
            }}
          />
        )}
      </>
    )
  }

  if (modo === 'limpieza') {
    return (
      <Sheet titulo="Agregar limpieza" onClose={onClose}>
        <p className="mt-2 text-sm text-slate-500">
          Elegí el día. Se suma al calendario y queda ordenada por fecha; las demás limpiezas no cambian.
        </p>
        <label className={ui.etiqueta}>Fecha de la limpieza</label>
        <input className={ui.campo} type="date" min={hoy > a.start_date ? hoy : a.start_date} max={sumarDias(a.end_date, -1)}
          value={fechaLimp} onChange={(e) => setFechaLimp(e.target.value)} />
        {msg}
        <button className={ui.primario} disabled={ocupado}
          onClick={() => {
            if (!fechaLimp) return setError('Elegí la fecha de la limpieza.')
            void ejecutar(async () => { await agregarLimpieza(a.id, fechaLimp); await cargarLimp() })
          }}>
          Agregar limpieza
        </button>
        {volver}
      </Sheet>
    )
  }

  if (modo === 'retiro') {
    return (
      <Sheet titulo="Registrar retiro" onClose={onClose}>
        <p className="mt-2 text-sm text-slate-500">Indicá cuántos baños retiraste de cada ubicación.</p>
        {a.locations.filter((l) => l.qty_rented > l.qty_picked_up).map((l) => {
          const quedan = l.qty_rented - l.qty_picked_up
          return (
            <div key={l.id}>
              <label className={ui.etiqueta}>📍 {l.address} (quedan {quedan})</label>
              <input className={ui.campo} type="number" inputMode="numeric" min={0} max={quedan} placeholder="0"
                value={cant[l.id] ?? ''} onChange={(e) => setCant({ ...cant, [l.id]: e.target.value })} />
            </div>
          )
        })}
        {msg}
        <button className={ui.primario} disabled={ocupado} onClick={confirmarRetiro}>Confirmar retiro</button>
        {volver}
      </Sheet>
    )
  }

  if (modo === 'editar') {
    return (
      <Sheet titulo="Modificar" onClose={onClose}>
        <label className={ui.etiqueta}>Nombre y apellido</label>
        <input className={ui.campo} value={ed.nombre} onChange={(e) => setEd({ ...ed, nombre: e.target.value })} />
        <label className={ui.etiqueta}>Teléfono</label>
        <input className={ui.campo} value={ed.tel} onChange={(e) => setEd({ ...ed, tel: e.target.value })} />
        <label className={ui.etiqueta}>Domicilio del cliente</label>
        <input className={ui.campo} value={ed.dom} onChange={(e) => setEd({ ...ed, dom: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={ui.etiqueta}>Inicio</label>
            <input className={ui.campo} type="date" value={ed.inicio} onChange={(e) => setEd({ ...ed, inicio: e.target.value })} />
          </div>
          <div>
            <label className={ui.etiqueta}>Fin</label>
            <input className={ui.campo} type="date" value={ed.fin} onChange={(e) => setEd({ ...ed, fin: e.target.value })} />
          </div>
        </div>
        <label className={ui.etiqueta}>Precio total</label>
        <input className={ui.campo} type="number" inputMode="numeric" value={ed.precio} onChange={(e) => setEd({ ...ed, precio: e.target.value })} />
        <p className="mt-2 text-xs text-slate-500">Ya pagado: {money(a.paid)}. Para saldar una deuda, bajá el precio hasta ese monto.</p>
        {msg}
        <button className={ui.primario} disabled={ocupado}
          onClick={() => void ejecutar(() => editarAlquiler(a.id, { ...ed, precio: Number(ed.precio) }))}>
          Guardar
        </button>
        {volver}
      </Sheet>
    )
  }

  return (
    <Sheet titulo={a.full_name} onClose={onClose}>
      <p className="mt-1 text-sm text-slate-500">
        Tel. {a.phone}{a.address_note ? ` · Domicilio: ${a.address_note}` : ''}
      </p>
      <span className={`mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${activo ? pill[s] : pill.gris}`}>
        {activo ? textoVence(a.days_left) : 'Finalizado'}
      </span>
      <p className="mt-2 text-sm text-slate-500">
        Pedido N.º {a.order_no}
        {activo && a.next_cleaning ? ` · Próxima limpieza: ${fecha(a.next_cleaning)}` : ''}
      </p>

      <div className={ui.caja}>
        <b>Alquiler</b>
        <div className="flex justify-between"><span>Período</span><span>{fecha(a.start_date)} → {fecha(a.end_date)}</span></div>
        {a.locations.map((l) => (
          <div key={l.id} className="flex items-start justify-between gap-2 border-t border-slate-200 py-2 dark:border-slate-800">
            <span className="min-w-0 break-words">📍 {l.address}{l.lat !== null ? ' · GPS' : ''}</span>
            <span className="flex shrink-0 items-center gap-2">
              {l.qty_rented - l.qty_picked_up} de {l.qty_rented}
              <button aria-label="Editar ubicación" onClick={() => abrirUbicacion(l)}>
                <Icono n="editar" className="h-4 w-4 text-slate-500" />
              </button>
            </span>
          </div>
        ))}
      </div>

      <div className={ui.caja}>
        <b>Observaciones</b>
        <textarea className={`${ui.campo} mt-2`} rows={3} maxLength={2000} value={obs} onChange={(e) => setObs(e.target.value)}
          placeholder="Ej.: portón verde, tocar timbre, dejar el baño al fondo…" />
        {obs.trim() !== (a.notes ?? '').trim() && (
          <button className={ui.primario} disabled={ocupado} onClick={() => void ejecutar(() => guardarObservaciones(a.id, obs))}>
            Guardar observaciones
          </button>
        )}
      </div>

      <div className={ui.caja}>
        <b>Limpiezas internas</b>
        {limp.length === 0 && (
          <p className="text-sm text-slate-500">
            {diasAlquiler < 10 ? 'Este alquiler dura menos de 10 días: no lleva limpieza interna.' : 'Sin limpiezas programadas.'}
          </p>
        )}
        {limp.map((l, i) => {
          const e = estadoLimp(l)
          return (
            <div key={l.id} className="flex items-center justify-between border-t border-slate-200 py-2 dark:border-slate-800">
              <span>Limpieza {i + 1} de {limp.length} · {fecha(l.due_date)}{l.manual ? ' · agregada' : ''}</span>
              <span className={`text-sm font-semibold ${e.cls}`}>
                {e.txt}
                {l.done_on && activo && (
                  <button className="ml-2 text-xs font-normal text-slate-500 underline" disabled={ocupado}
                    onClick={() => void ejecutar(async () => { await deshacerLimpieza(l.id); await cargarLimp() })}>
                    Deshacer
                  </button>
                )}
                {!l.done_on && activo && (
                  <button className="ml-2 text-xs font-normal text-red-600 underline dark:text-red-400" disabled={ocupado}
                    onClick={() => {
                      if (window.confirm(`¿Eliminar la limpieza del ${fecha(l.due_date)}?`))
                        void ejecutar(async () => { await eliminarLimpieza(l.id); await cargarLimp() })
                    }}>
                    Eliminar
                  </button>
                )}
              </span>
            </div>
          )
        })}
        {activo && (
          <button className={ui.secundario} onClick={() => { setFechaLimp(''); ir('limpieza') }}>Agregar limpieza</button>
        )}
      </div>

      <div className={ui.caja}>
        <b>Economía</b>
        <div className="flex justify-between"><span>Precio total</span><span>{money(a.total_price)}</span></div>
        <div className="flex justify-between"><span>Pagado</span><span>{money(a.paid)}</span></div>
        <div className="flex justify-between"><span>Saldo</span>
          <b className={a.balance > 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}>{money(a.balance)}</b>
        </div>
      </div>

      <div className={ui.caja}>
        <b>Pagos</b> <span className="text-xs text-slate-500">(tocá uno para corregirlo)</span>
        {a.payments.length === 0 && <p className="text-sm text-slate-500">Sin pagos registrados.</p>}
        {a.payments.map((p) => (
          <button key={p.id} onClick={() => abrirPago(p.id, p.amount, p.paid_on)}
            className="flex w-full items-center justify-between border-t border-slate-200 py-2 text-left dark:border-slate-800">
            <span>{fecha(p.paid_on)}</span>
            <span className="flex items-center gap-1">{money(p.amount)} <Icono n="editar" className="h-4 w-4 text-slate-400" /></span>
          </button>
        ))}
      </div>

      {msg}
      {a.balance > 0 && (
        <>
          <button className={ui.primario} onClick={() => { setMonto(''); setFechaPago(hoyISO()); ir('pago') }}>Registrar pago</button>
          <button className={ui.secundario} disabled={ocupado} onClick={() => void ejecutar(() => marcarPagado(a.id))}>
            Marcar como pagado
          </button>
        </>
      )}
      {activo && limp.some((l) => !l.done_on) && (
        <button className={ui.secundario} disabled={ocupado}
          onClick={() => void ejecutar(async () => { await marcarLimpieza(a.id, hoyISO()); await cargarLimp() })}>
          Marcar limpieza hecha
        </button>
      )}
      {activo && <button className={ui.secundario} onClick={() => { setCant({}); ir('retiro') }}>Marcar como retirado</button>}
      <button className={ui.secundario} onClick={() => ir('editar')}>Modificar datos, fechas y precio</button>
      <button className={ui.secundario} onClick={() => onNuevo(a.client_id)}>Nuevo alquiler para este cliente</button>
    </Sheet>
  )
}
