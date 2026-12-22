export type Ubicacion = {
  id: string
  address: string
  qty_rented: number
  qty_picked_up: number
  lat: number | null
  lng: number | null
}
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
  order_no: number
  cleaning_due: boolean
  next_cleaning: string | null
  notes: string | null
}
export type Cliente = { id: string; full_name: string; phone: string; address_note: string | null; archived: boolean }
export type Inventario = {
  total: number
  maintenance: number
  rented: number
  available: number
  manual_maintenance: number
  cleaning: number
}
export type TareaLimpieza = {
  rental_id: string
  order_no: number
  full_name: string
  phone: string
  next_due: string
  days_late: number
  pending_due: number
  on_site: number
  locations: { address: string; qty: number }[]
}
export type NuevoAlquiler = {
  clienteId: string | null
  nombre: string
  telefono: string
  domicilio: string
  inicio: string
  fin: string
  precio: number
  entregado: number
  ubicaciones: { address: string; qty: number; lat: number | null; lng: number | null }[]
}

export type LimpiezaFila = { id: string; due_date: string; done_on: string | null; manual: boolean }

export type FilaFacturacion = {
  month: string
  billed: number
  rentals: number
  bathrooms: number
  collected: number
  pending: number
}

export type LimpiezaDia = {
  cleaning_id: string
  rental_id: string
  due_date: string
  done_on: string | null
  manual: boolean
  order_no: number
  full_name: string
  phone: string
  on_site: number
  locations: { address: string; qty: number }[]
}
