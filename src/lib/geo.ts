export type Punto = { lat: number; lon: number }

const CIUDAD = 'San Rafael, Mendoza'
const CENTRO: Punto = { lat: -34.6177, lon: -68.3301 }
let ultimaConsulta = 0
const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export function distanciaKm(a: Punto, b: Punto) {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLon = (b.lon - a.lon) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

// Ubica una dirección con OpenStreetMap (gratis, ~1 consulta por segundo). Resultado guardado en el teléfono.
export async function geocodificar(dir: string): Promise<Punto | null> {
  const clave = 'geo1:' + dir.trim().toLowerCase()
  try {
    const g = localStorage.getItem(clave)
    if (g) return JSON.parse(g) as Punto
  } catch {
    /* sin caché */
  }
  const espera = 1100 - (Date.now() - ultimaConsulta)
  if (espera > 0) await esperar(espera)
  ultimaConsulta = Date.now()
  try {
    const q = encodeURIComponent(`${dir}, ${CIUDAD}, Argentina`)
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ar&q=${q}`)
    if (!r.ok) return null
    const datos = (await r.json()) as { lat: string; lon: string }[]
    if (datos.length === 0) return null
    const p: Punto = { lat: Number(datos[0].lat), lon: Number(datos[0].lon) }
    if (distanciaKm(p, CENTRO) > 60) return null // descarta coincidencias de otra ciudad
    try {
      localStorage.setItem(clave, JSON.stringify(p))
    } catch {
      /* sin caché */
    }
    return p
  } catch {
    return null
  }
}

export function posicionActual(): Promise<Punto | null> {
  return new Promise((res) => {
    if (!('geolocation' in navigator)) return res(null)
    navigator.geolocation.getCurrentPosition(
      (p) => res({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => res(null),
      { timeout: 8000, maximumAge: 60000 }
    )
  })
}

// Vecino más cercano: desde el origen (o la primera parada) va siempre a la parada más próxima.
export function ordenarPorCercania<T extends { id: string }>(items: T[], pts: Record<string, Punto>, origen: Punto | null): T[] {
  const pendientes = [...items]
  const res: T[] = []
  let actual: Punto | null = origen
  if (!actual && pendientes.length > 0) {
    const primero = pendientes.shift() as T
    res.push(primero)
    actual = pts[primero.id] ?? null
  }
  while (pendientes.length > 0 && actual) {
    let mejor = 0
    let dMin = Infinity
    pendientes.forEach((p, i) => {
      const d = distanciaKm(actual as Punto, pts[p.id])
      if (d < dMin) {
        dMin = d
        mejor = i
      }
    })
    const [sig] = pendientes.splice(mejor, 1)
    res.push(sig)
    actual = pts[sig.id]
  }
  return res.concat(pendientes)
}

// Arma la ruta: [tu ubicación] -> paradas -> [tu ubicación] (si volver = true).
// Google Maps admite hasta 9 paradas intermedias por enlace: si hay más, se divide en tramos
// que se encadenan (el destino de un tramo es el origen del siguiente).
export function enlacesMaps(paradas: { direccion: string; punto: Punto | null }[], inicio: Punto | null, volver: boolean): string[] {
  const codif = (s: string) => encodeURIComponent(s)
  const coord = (p: Punto) => codif(`${p.lat},${p.lon}`)
  // '' = "mi ubicación actual" (sin origen explícito): Google usa donde estés al abrir el enlace.
  const puntos: string[] = [inicio ? coord(inicio) : '']
  // Si la parada tiene punto GPS, ese punto tiene prioridad sobre la dirección escrita.
  paradas.forEach((p) => puntos.push(p.punto ? coord(p.punto) : codif(`${p.direccion}, ${CIUDAD}`)))
  if (inicio && volver) puntos.push(coord(inicio))

  const tramos: string[] = []
  for (let i = 0; i < puntos.length - 1; i += 10) {
    const fin = Math.min(i + 10, puntos.length - 1)
    const via = puntos.slice(i + 1, fin)
    let u = `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${puntos[fin]}`
    if (puntos[i]) u += `&origin=${puntos[i]}`
    if (via.length > 0) u += `&waypoints=${via.join('%7C')}`
    tramos.push(u)
  }
  return tramos
}
