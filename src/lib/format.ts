const ars = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })
export const money = (n: number) => ars.format(Number(n))
export const fecha = (iso: string) => iso.split('-').reverse().join('/')
export const mensaje = (e: unknown) => (e instanceof Error ? e.message : 'Error inesperado')

function aISO(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${dia}`
}
export const hoyISO = () => aISO(new Date())
export function sumarDias(iso: string, n: number) {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return aISO(d)
}

export type Semaforo = 'verde' | 'amarillo' | 'rojo'
export const semaforo = (dias: number): Semaforo => (dias <= 0 ? 'rojo' : dias <= 2 ? 'amarillo' : 'verde')
export function textoVence(dias: number) {
  if (dias < 0) return `Vencido hace ${-dias} ${-dias === 1 ? 'día' : 'días'} · retirar`
  if (dias === 0) return 'Vence hoy · retirar'
  if (dias <= 2) return `Vence en ${dias} ${dias === 1 ? 'día' : 'días'}`
  return `Vigente · ${dias} días`
}
