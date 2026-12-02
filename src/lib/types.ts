export type Ubicacion = { id: string; address: string; qty_rented: number; qty_picked_up: number }
export type Pago = { id: string; amount: number; paid_on: string }
export type Alquiler = {
  id: string
  client_id: string
  full_name: string
  phone: string
  address_note: string | null
  start_date: string
  end_date: string
  total_price: number
  status: 'activo' | 'finalizado'
  paid: number
  balance: number
  on_site: number
  total_qty: number
  days_left: number
  locations: Ubicacion[]
  payments: Pago[]
}
export type Cliente = { id: string; full_name: string; phone: string; address_note: string | null }
export type Inventario = { total: number; maintenance: number; rented: number; available: number }
export type NuevoAlquiler = {
  clienteId: string | null
  nombre: string
  telefono: string
  domicilio: string
  inicio: string
  fin: string
  precio: number
  entregado: number
  ubicaciones: { address: string; qty: number }[]
}
