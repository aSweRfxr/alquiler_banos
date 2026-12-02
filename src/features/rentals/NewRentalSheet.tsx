import { useEffect, useState } from 'react'
import Sheet from '../../components/Sheet'
import { Icono } from '../../components/Icons'
import { ui } from '../../components/ui'
import { crearAlquiler, listarClientes } from '../../lib/api'
import { hoyISO, mensaje, money, sumarDias } from '../../lib/format'
import type { Cliente } from '../../lib/types'

type Fila = { address: string; qty: string }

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
  const [filas, setFilas] = useState<Fila[]>([{ address: '', qty: '1' }])
  const [precio, setPrecio] = useState('')
  const [entregado, setEntregado] = useState('0')
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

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

  function cambiarFila(i: number, campo: keyof Fila, valor: string) {
    setFilas(filas.map((f, j) => (j === i ? { ...f, [campo]: valor } : f)))
  }

  async function guardar() {
    setError(null)
    const p = Number(precio)
    const e = Number(entregado || 0)
    if (!nombre.trim() || !tel.trim()) return setError('Completá nombre y teléfono.')
    if (!inicio || !fin || fin < inicio) return setError('La fecha de fin no puede ser anterior al inicio.')
    if (filas.some((f) => !f.address.trim() || !Number.isInteger(Number(f.qty)) || Number(f.qty) < 1))
      return setError('Cada ubicación necesita dirección y al menos 1 baño.')
    if (total > disponibles) return setError(`Pedís ${total} baños y solo hay ${disponibles} disponibles.`)
    if (!(p > 0)) return setError('Ingresá un precio total mayor a 0.')
    if (e < 0 || e > p) return setError('El dinero entregado no puede superar el precio total.')
    setOcupado(true)
    try {
      await crearAlquiler({
        clienteId: clienteId || null, nombre, telefono: tel, domicilio: dom, inicio, fin,
        precio: p, entregado: e,
        ubicaciones: filas.map((f) => ({ address: f.address.trim(), qty: Number(f.qty) }))
      })
      await onCreado()
    } catch (err) {
      setError(mensaje(err))
      setOcupado(false)
    }
  }

  return (
    <Sheet titulo="Nuevo alquiler" onClose={onClose}>
      <label className={ui.etiqueta}>Cliente existente</label>
      <select className={ui.campo} value={clienteId} onChange={(e) => elegir(e.target.value, clientes)}>
        <option value="">— Cliente nuevo —</option>
        {clientes.map((c) => (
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
        <div key={i} className="mb-2 grid grid-cols-[1fr_72px_44px] gap-2">
          <input className={ui.campo} placeholder="Dirección" value={f.address} onChange={(e) => cambiarFila(i, 'address', e.target.value)} />
          <input className={ui.campo} type="number" inputMode="numeric" min={1} value={f.qty} onChange={(e) => cambiarFila(i, 'qty', e.target.value)} />
          <button aria-label="Quitar ubicación" disabled={filas.length === 1}
            onClick={() => setFilas(filas.filter((_, j) => j !== i))}
            className="grid place-items-center rounded-xl border border-slate-300 disabled:opacity-40 dark:border-slate-700">
            <Icono n="cerrar" />
          </button>
        </div>
      ))}
      <button className={ui.secundario} onClick={() => setFilas([...filas, { address: '', qty: '1' }])}>
        <Icono n="mas" className="mr-1 inline h-5 w-5" /> Agregar ubicación
      </button>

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
  )
}
