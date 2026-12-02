import { useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../../lib/supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function entrar(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setEnviando(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: clave })
    setEnviando(false)
    if (error) setError('Email o contraseña incorrectos.')
  }

  const campo =
    'w-full rounded-xl border border-slate-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900'

  return (
    <main className="mx-auto max-w-sm p-6 pt-16">
      <h1 className="text-center text-2xl font-bold">🚽 Baños Móviles</h1>
      <p className="mb-6 mt-1 text-center text-sm text-slate-500">Iniciá sesión para continuar</p>
      <form onSubmit={entrar} className="space-y-3">
        <input className={campo} type="email" autoComplete="email" placeholder="Email" value={email}
          onChange={(e) => setEmail(e.target.value)} required />
        <input className={campo} type="password" autoComplete="current-password" placeholder="Contraseña"
          value={clave} onChange={(e) => setClave(e.target.value)} required />
        {error && <p className="rounded-lg bg-red-100 p-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
        <button disabled={enviando}
          className="w-full rounded-xl bg-teal-700 p-3 font-semibold text-white disabled:opacity-60">
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  )
}
