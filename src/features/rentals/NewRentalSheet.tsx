import { useEffect, useState } from 'react'
import Sheet from '../../components/Sheet'
import { Icono } from '../../components/Icons'
import { ui } from '../../components/ui'
import MapPicker from '../maps/MapPicker'
import { crearAlquiler, guardarObservaciones, listarClientes } from '../../lib/api'
import { hoyISO, mensaje, money, sumarDias } from '../../lib/format'
import type { Cliente } from '../../lib/types'

type Fila = { address: string; qty: string; lat: number | null; lng: number | null; modo: 'direccion' | 'gps' }
const nueva = (): Fila => ({ address: '', qty: '1', lat: null, lng: null, modo: 'direccion' })

export default function NewRentalSheet({ disponibles, clienteInicial, onClose, onCreado }: {
  disponibles: number
  clienteInicial?: string
  onClose: () => void
  onCreado: () => Promise<void>
}) {
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [clienteId, setClienteId] = useState('')
  const [nombre, setNombre] = useState('')
  const [tel, setTel] = useState('')
  const [dom, setDom] = useState('')
  const [inicio, setInicio] = useState(hoyISO())
  const [fin, setFin] = useState(sumarDias(hoyISO(), 7))
  const [filas, setFilas] = useState<Fila[]>([nueva()])
  const [precio, setPrecio] = useState('')
  const [entregado, setEntregado] = useState('0')
  const [notas, setNotas] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [mapaFila, setMapaFila] = useState<number | null>(null)

  function elegir(id: string, lista: Cliente[]) {
    setClienteId(id)
    const c = lista.find((x) => x.id === id)
    setNombre(c?.full_name ?? '')
    setTel(c?.phone ?? '')
    setDom(c?.address_note ?? '')
  }

  useEffect(() => {
    listarClientes()
      .then((l) => {
        setClientes(l)
        if (clienteInicial) elegir(clienteInicial, l)
      })
      .catch((e) => setError(mensaje(e)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const total = filas.reduce((t, f) => t + (Number(f.qty) || 0), 0)
  const saldo = (Number(precio) || 0) - (Number(entregado) || 0)

  function editarFila(i: number, cambios: Partial<Fila>) {
    setFilas(filas.map((f, j) => (j === i ? { ...f, ...cambios } : f)))
  }

  function elegirModo(i: number, modo: 'direccion' | 'gps') {
    editarFila(i, { modo })
    if (modo === 'gps' && filas[i].lat === null) setMapaFila(i)
  }

  async function guardar() {
    setError(null)
    const p = Number(precio)
    const e = Number(entregado || 0)
    if (!nombre.trim() || !tel.trim()) return setError('Completá nombre y teléfono.')
    if (!inicio || !fin || fin < inicio) return setError('La fecha de fin no puede ser anterior al inicio.')
    if (filas.some((f) => (!f.address.trim() && f.lat === null) || !Number.isInteger(Number(f.qty)) || Number(f.qty) < 1))
      return setError('Cada ubicación necesita una dirección o un punto GPS, y al menos 1 baño.')
    if (total > disponibles) return setError(`Pedís ${total} baños y solo hay ${disponibles} disponibles.`)
    if (!(p > 0)) return setError('Ingresá un precio total mayor a 0.')
    if (e < 0 || e > p) return setError('El dinero entregado no puede superar el precio total.')
    setOcupado(true)
    try {
      const idNuevo = await crearAlquiler({
        clienteId: clienteId || null, nombre, telefono: tel, domicilio: dom, inicio, fin,
        precio: p, entregado: e,
        ubicaciones: filas.map((f) => ({
          address: f.address.trim() || 'Ubicación en el mapa (GPS)',
          qty: Number(f.qty),
          lat: f.lat,
          lng: f.lng
        }))
      })
      if (notas.trim()) {
        try {
          await guardarObservaciones(String(idNuevo), notas)
        } catch {
          /* el alquiler ya se creó: las observaciones se pueden cargar después desde la ficha */
        }
      }
      await onCreado()
    } catch (err) {
      setError(mensaje(err))
      setOcupado(false)
    }
  }

  const filaMapa = mapaFila !== null ? filas[mapaFila] : undefined
  const pestana = (activa: boolean) =>
    `flex items-center justify-center gap-1 py-2.5 ${activa ? 'bg-teal-700 text-white' : 'bg-white dark:bg-slate-900'}`

  return (
    <>
      <Sheet titulo="Nuevo alquiler" onClose={onClose}>
        <label className={ui.etiqueta}>Cliente existente</label>
        <select className={ui.campo} value={clienteId} onChange={(e) => elegir(e.target.value, clientes)}>
          <option value="">— Cliente nuevo —</option>
          {clientes.filter((c) => !c.archived || c.id === clienteInicial).map((c) => (
            <option key={c.id} value={c.id}>{c.full_name}</option>
          ))}
        </select>
        <label className={ui.etiqueta}>Nombre y apellido</label>
        <input className={ui.campo} value={nombre} readOnly={!!clienteId} onChange={(e) => setNombre(e.target.value)} />
        <label className={ui.etiqueta}>Teléfono</label>
        <input className={ui.campo} inputMode="tel" value={tel} readOnly={!!clienteId} onChange={(e) => setTel(e.target.value)} />
        <label className={ui.etiqueta}>Domicilio del cliente (opcional)</label>
        <input className={ui.campo} value={dom} readOnly={!!clienteId} onChange={(e) => setDom(e.target.value)} />

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={ui.etiqueta}>Inicio</label>
            <input className={ui.campo} type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
          </div>
          <div>
            <label className={ui.etiqueta}>Fin</label>
            <input className={ui.campo} type="date" value={fin} onChange={(e) => setFin(e.target.value)} />
          </div>
        </div>

        <label className={ui.etiqueta}>Ubicaciones y cantidad de baños</label>
        {filas.map((f, i) => (
          <div key={i} className={`${ui.caja} mb-2 mt-0`}>
            <div className="grid grid-cols-[1fr_72px_44px] gap-2">
              <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-slate-300 text-sm font-semibold dark:border-slate-700">
                <button className={pestana(f.modo === 'direccion')} onClick={() => elegirModo(i, 'direccion')}>Dirección</button>
                <button className={pestana(f.modo === 'gps')} onClick={() => elegirModo(i, 'gps')}>
                  <Icono n="gps" className="h-4 w-4" /> GPS
                </button>
              </div>
              <input className={ui.campo} type="number" inputMode="numeric" min={1} value={f.qty}
                onChange={(e) => editarFila(i, { qty: e.target.value })} aria-label="Cantidad de baños" />
              <button aria-label="Quitar ubicación" disabled={filas.length === 1}
                onClick={() => setFilas(filas.filter((_, j) => j !== i))}
                className="grid place-items-center rounded-xl border border-slate-300 disabled:opacity-40 dark:border-slate-700">
                <Icono n="cerrar" />
              </button>
            </div>

            {f.modo === 'direccion' ? (
              <>
                <input className={`${ui.campo} mt-2`} placeholder="Calle y número, barrio, referencia…" value={f.address}
                  onChange={(e) => editarFila(i, { address: e.target.value })} />
                {f.lat !== null && <p className="mt-1 text-xs text-teal-700 dark:text-teal-300">También tiene punto GPS: la ruta usa el GPS primero.</p>}
              </>
            ) : (
              <div className="mt-2">
                {f.lat !== null && f.lng !== null ? (
                  <p className="text-sm font-semibold text-teal-700 dark:text-teal-300">
                    Punto marcado ✓ ({f.lat.toFixed(5)}, {f.lng.toFixed(5)})
                  </p>
                ) : (
                  <p className="text-sm text-slate-500">Todavía no marcaste ningún punto.</p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button className={ui.secundario} onClick={() => setMapaFila(i)}>
                    {f.lat !== null ? 'Cambiar punto' : 'Elegir en el mapa'}
                  </button>
                  <button className={ui.secundario} disabled={f.lat === null} onClick={() => editarFila(i, { lat: null, lng: null })}>
                    Quitar punto
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
        <button className={ui.secundario} onClick={() => setFilas([...filas, nueva()])}>
          <Icono n="mas" className="mr-1 inline h-5 w-5" /> Agregar ubicación
        </button>
        <p className="mt-1 text-xs text-slate-500">Si una ubicación tiene dirección y GPS, la ruta siempre usa el punto GPS.</p>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={ui.etiqueta}>Precio total (ARS)</label>
            <input className={ui.campo} type="number" inputMode="numeric" value={precio} onChange={(e) => setPrecio(e.target.value)} />
          </div>
          <div>
            <label className={ui.etiqueta}>Entregado hoy</label>
            <input className={ui.campo} type="number" inputMode="numeric" value={entregado} onChange={(e) => setEntregado(e.target.value)} />
          </div>
        </div>

        <label className={ui.etiqueta}>Observaciones (opcional)</label>
        <textarea className={ui.campo} rows={3} maxLength={2000} value={notas} onChange={(e) => setNotas(e.target.value)}
          placeholder="Ej.: portón verde, tocar timbre, dejar el baño al fondo…" />

        <div className={ui.caja}>
          <div className="flex justify-between"><span>Total de baños</span><b>{total}</b></div>
          <div className="flex justify-between"><span>Disponibles ahora</span><span>{disponibles}</span></div>
          <div className="flex justify-between"><span>Saldo pendiente</span><b>{money(saldo)}</b></div>
        </div>
        {error && <p className={ui.error}>{error}</p>}
        <button className={ui.primario} disabled={ocupado} onClick={guardar}>
          {ocupado ? 'Guardando…' : 'Guardar alquiler'}
        </button>
      </Sheet>

      {filaMapa && mapaFila !== null && (
        <MapPicker
          inicial={filaMapa.lat !== null && filaMapa.lng !== null ? { lat: filaMapa.lat, lng: filaMapa.lng } : null}
          direccion={filaMapa.address}
          onClose={() => setMapaFila(null)}
          onConfirm={(lat, lng) => {
            editarFila(mapaFila, { lat, lng, modo: 'gps' })
            setMapaFila(null)
          }}
        />
      )}
    </>
  )
}
