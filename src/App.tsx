// Etapa 1: esqueleto para verificar que la publicación en GitHub Pages y la PWA funcionan.
// En las próximas etapas se reemplaza por el panel real conectado a Supabase.
const kpis = [
  { label: 'Total de baños', value: '—' },
  { label: 'Disponibles', value: '—' },
  { label: 'Alquilados', value: '—' },
  { label: 'En mantenimiento', value: '—' }
]

export default function App() {
  const supabaseListo = Boolean(import.meta.env.VITE_SUPABASE_URL)
  return (
    <main className="mx-auto max-w-xl p-4">
      <header className="flex items-center justify-between py-2">
        <h1 className="text-xl font-bold">🚽 Baños Móviles</h1>
      </header>
      <section className="mt-2 grid grid-cols-2 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <b className="block text-3xl">{k.value}</b>
            <span className="text-sm text-slate-500">{k.label}</span>
          </div>
        ))}
      </section>
      <p className="mt-6 rounded-xl bg-amber-100 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
        Etapa 1 completa: la página está publicada.{' '}
        {supabaseListo ? 'Supabase configurado.' : 'Falta conectar Supabase (siguiente etapa).'}
      </p>
    </main>
  )
}
