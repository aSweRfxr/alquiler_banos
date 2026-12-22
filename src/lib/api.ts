import { supabase } from './supabase'
import type { Alquiler, Cliente, FilaFacturacion, Inventario, LimpiezaDia, LimpiezaFila, NuevoAlquiler, TareaLimpieza } from './types'

async function llamar(nombre: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(nombre, args)
  if (error) throw new Error(error.message)
  return data
}

export async function listarAlquileres(): Promise<Alquiler[]> {
  const { data, error } = await supabase.from('rental_summary').select('*').order('end_date', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []) as Alquiler[]
}

export async function listarClientes(): Promise<Cliente[]> {
  const { data, error } = await supabase.from('clients').select('id,full_name,phone,address_note,archived').order('full_name')
  if (error) throw new Error(error.message)
  return (data ?? []) as Cliente[]
}

export async function leerInventario(): Promise<Inventario> {
  const leer = () => supabase.from('inventory').select('total,maintenance,rented,available,manual_maintenance,cleaning').maybeSingle()
  let r = await leer()
  if (!r.error && !r.data) {
    await llamar('set_inventory', { p_total: 0, p_maint: 0 })
    r = await leer()
  }
  if (r.error) throw new Error(r.error.message)
  return r.data as Inventario
}

export const guardarInventario = (total: number, mant: number) =>
  llamar('set_inventory', { p_total: total, p_maint: mant })

export const crearAlquiler = (n: NuevoAlquiler) =>
  llamar('create_rental', {
    p_client_id: n.clienteId,
    p_full_name: n.nombre,
    p_phone: n.telefono,
    p_address_note: n.domicilio,
    p_start: n.inicio,
    p_end: n.fin,
    p_price: n.precio,
    p_paid: n.entregado,
    p_locations: n.ubicaciones
  })

export const registrarPago = (id: string, monto: number, fecha: string) =>
  llamar('register_payment', { p_rental_id: id, p_amount: monto, p_paid_on: fecha })
export const marcarPagado = (id: string) => llamar('mark_paid', { p_rental_id: id })
export const actualizarPago = (id: string, monto: number, fecha: string) =>
  llamar('update_payment', { p_payment_id: id, p_amount: monto, p_paid_on: fecha })
export const eliminarPago = (id: string) => llamar('delete_payment', { p_payment_id: id })

export const editarAlquiler = (
  id: string,
  d: { nombre: string; tel: string; dom: string; inicio: string; fin: string; precio: number }
) =>
  llamar('update_rental', {
    p_rental_id: id,
    p_full_name: d.nombre,
    p_phone: d.tel,
    p_address_note: d.dom,
    p_start: d.inicio,
    p_end: d.fin,
    p_price: d.precio
  })

export const registrarRetiro = (id: string, items: { location_id: string; qty: number }[], fecha: string) =>
  llamar('register_pickup', { p_rental_id: id, p_items: items, p_date: fecha })

export async function listarLimpiezas(): Promise<TareaLimpieza[]> {
  const { data, error } = await supabase.from('cleaning_tasks').select('*').order('next_due', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []) as TareaLimpieza[]
}

export const marcarLimpieza = (rentalId: string, fecha: string) =>
  llamar('complete_cleaning', { p_rental_id: rentalId, p_date: fecha })

export async function listarLimpiezasDe(rentalId: string): Promise<LimpiezaFila[]> {
  const { data, error } = await supabase
    .from('rental_cleanings')
    .select('id,due_date,done_on,manual')
    .eq('rental_id', rentalId)
    .order('due_date', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []) as LimpiezaFila[]
}

export const deshacerLimpieza = (id: string) => llamar('undo_cleaning', { p_cleaning_id: id })

export async function listarFacturacion(): Promise<FilaFacturacion[]> {
  const { data, error } = await supabase.from('monthly_billing').select('*').order('month', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as FilaFacturacion[]
}

export const agregarLimpieza = (rentalId: string, fecha: string) =>
  llamar('add_cleaning', { p_rental_id: rentalId, p_date: fecha })
export const eliminarLimpieza = (id: string) => llamar('delete_cleaning', { p_cleaning_id: id })
export const eliminarCliente = (id: string) => llamar('delete_client', { p_client_id: id })

export const guardarObservaciones = (rentalId: string, notas: string) =>
  llamar('update_rental_notes', { p_rental_id: rentalId, p_notes: notas })

export const editarUbicacion = (id: string, address: string, lat: number | null, lng: number | null) =>
  llamar('update_location', { p_location_id: id, p_address: address, p_lat: lat, p_lng: lng })

export async function listarCalendarioLimpiezas(desde: string, hasta: string): Promise<LimpiezaDia[]> {
  const { data, error } = await supabase
    .from('cleaning_calendar')
    .select('*')
    .gte('due_date', desde)
    .lte('due_date', hasta)
    .order('due_date', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []) as LimpiezaDia[]
}
