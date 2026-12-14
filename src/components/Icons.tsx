const D = {
  inicio: ['M3 11l9-8 9 8', 'M5 10v10h14V10', 'M10 20v-6h4v6'],
  historial: ['M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8', 'M3 3v5h5', 'M12 7v5l3 2'],
  buscar: ['M11 4a7 7 0 100 14 7 7 0 000-14z', 'M20 20l-3.5-3.5'],
  mas: ['M12 5v14M5 12h14'],
  cerrar: ['M6 6l12 12M18 6L6 18'],
  ajustes: [
    'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1',
    'M15 4a2 2 0 100 4 2 2 0 000-4z',
    'M9 10a2 2 0 100 4 2 2 0 000-4z',
    'M17 16a2 2 0 100 4 2 2 0 000-4z'
  ],
  editar: ['M4 20h4L19 9l-4-4L4 16z'],
  ruta: ['M6 17a2 2 0 100 4 2 2 0 000-4z', 'M18 3a2 2 0 100 4 2 2 0 000-4z', 'M8 19h7a3.5 3.5 0 000-7H9a3.5 3.5 0 010-7h7'],
  arriba: ['M6 15l6-6 6 6'],
  abajo: ['M6 9l6 6 6-6'],
  facturacion: ['M5 20V12M12 20V4M19 20v-6'],
  clientes: ['M12 4a4 4 0 100 8 4 4 0 000-8z', 'M4 20a8 8 0 0116 0'],
  gps: ['M12 8a4 4 0 100 8 4 4 0 000-8z', 'M12 2v3M12 19v3M2 12h3M19 12h3'],
  campana: ['M6 8a6 6 0 1112 0c0 7 3 9 3 9H3s3-2 3-9', 'M10 21a2 2 0 004 0'],
  salir: ['M9 4H5v16h4', 'M16 8l4 4-4 4', 'M20 12H9']
}

export type NombreIcono = keyof typeof D

export function Icono({ n, className = 'h-5 w-5' }: { n: NombreIcono; className?: string }) {
  const trazos: string[] = D[n]
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"
      strokeLinejoin="round" className={className} aria-hidden="true">
      {trazos.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}
