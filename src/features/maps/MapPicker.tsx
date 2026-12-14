import { useEffect, useRef, useState } from 'react'
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import Sheet from '../../components/Sheet'
import { ui } from '../../components/ui'
import { geocodificar, posicionActual } from '../../lib/geo'

type Pin = { lat: number; lng: number }
const CENTRO: [number, number] = [-34.6177, -68.3301] // San Rafael, Mendoza

const icono = L.divIcon({
  className: '',
  html: '<svg width="34" height="44" viewBox="0 0 24 32"><path d="M12 1C5.9 1 1 5.9 1 12c0 8.5 11 19 11 19s11-10.5 11-19C23 5.9 18.1 1 12 1z" fill="#dc2626" stroke="#ffffff" stroke-width="2"/><circle cx="12" cy="12" r="4.5" fill="#ffffff"/></svg>',
  iconSize: [34, 44],
  iconAnchor: [17, 44]
})

// Mapa gratuito (OpenStreetMap): tocá el lugar exacto y confirmá. Sirve para calles sin nombre o barrios privados.
export default function MapPicker({ inicial, direccion, onConfirm, onClose }: {
  inicial: Pin | null
  direccion: string
  onConfirm: (lat: number, lng: number) => void
  onClose: () => void
}) {
  const contenedor = useRef<HTMLDivElement>(null)
  const mapa = useRef<L.Map | null>(null)
  const marca = useRef<L.Marker | null>(null)
  const [punto, setPunto] = useState<Pin | null>(inicial)
  const [buscando, setBuscando] = useState(false)

  function poner(lat: number, lng: number) {
    const m = mapa.current
    if (!m) return
    if (marca.current) marca.current.setLatLng([lat, lng])
    else marca.current = L.marker([lat, lng], { icon: icono }).addTo(m)
    setPunto({ lat, lng })
  }

  useEffect(() => {
    if (!contenedor.current) return
    const m = L.map(contenedor.current).setView(inicial ? [inicial.lat, inicial.lng] : CENTRO, inicial ? 18 : 15)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap'
    }).addTo(m)
    mapa.current = m
    if (inicial) marca.current = L.marker([inicial.lat, inicial.lng], { icon: icono }).addTo(m)
    m.on('click', (e: L.LeafletMouseEvent) => poner(e.latlng.lat, e.latlng.lng))
    setTimeout(() => m.invalidateSize(), 150)

    if (!inicial) {
      // Sin punto previo: centra el mapa en la dirección escrita o, si no se ubica, en tu posición.
      void (async () => {
        const g = direccion.trim() ? await geocodificar(direccion) : null
        const c = g ? { lat: g.lat, lng: g.lon } : await (async () => {
          const p = await posicionActual()
          return p ? { lat: p.lat, lng: p.lon } : null
        })()
        if (c && mapa.current) mapa.current.setView([c.lat, c.lng], 17)
      })()
    }
    return () => {
      m.remove()
      mapa.current = null
      marca.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function irAMiUbicacion() {
    setBuscando(true)
    const p = await posicionActual()
    setBuscando(false)
    if (p && mapa.current) {
      mapa.current.setView([p.lat, p.lon], 18)
      poner(p.lat, p.lon)
    }
  }

  return (
    <Sheet titulo="Elegir ubicación en el mapa" onClose={onClose}>
      <p className="mb-2 text-sm text-slate-500">
        Tocá el lugar exacto donde queda el baño y confirmá. Con dos dedos podés acercar el mapa.
      </p>
      <div ref={contenedor} className="relative isolate h-[48vh] w-full overflow-hidden rounded-xl" />
      <p className="mt-2 text-sm text-slate-500">
        {punto ? `Punto elegido: ${punto.lat.toFixed(5)}, ${punto.lng.toFixed(5)}` : 'Todavía no elegiste ningún punto.'}
      </p>
      <button className={ui.secundario} disabled={buscando} onClick={() => void irAMiUbicacion()}>
        {buscando ? 'Buscando…' : 'Usar mi ubicación actual'}
      </button>
      <button className={ui.primario} disabled={!punto} onClick={() => punto && onConfirm(punto.lat, punto.lng)}>
        Confirmar este punto
      </button>
    </Sheet>
  )
}
