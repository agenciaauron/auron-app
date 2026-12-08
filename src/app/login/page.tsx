'use client'

import { FormEvent, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function LoginPage() {
  const router = useRouter()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  // "Esqueci minha senha": manda um link por e-mail para criar uma senha nova.
  const [forgot, setForgot] = useState(false)
  const [sent, setSent] = useState(false)

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('erro') === 'link') {
      queueMicrotask(() =>
        setError('Esse link expirou ou já foi usado. Peça um novo em "Esqueci minha senha".')
      )
    }
  }, [])

  async function handleForgot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError('')
    const { error: resetError } = await createClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/confirm?next=/nova-senha`,
    })
    setLoading(false)
    if (resetError) {
      setError(
        resetError.status === 429
          ? 'Muitas tentativas. Espere alguns minutos e tente de novo.'
          : 'Não foi possível enviar o e-mail agora. Peça para o gestor gerar o link na tela Equipe.'
      )
      return
    }
    setSent(true)
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setLoading(true)
    setError('')

    const supabase = createClient()

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      setError('E-mail ou senha incorretos.')
      setLoading(false)
      return
    }

    router.push('/dashboard')
    router.refresh()
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-ink-950 px-6">
      <div className="w-full max-w-md rounded-2xl border border-ink-800 bg-ink-900 p-8">

        <div className="mb-8">
          <p className="text-sm font-medium text-auron-400">
            Auron Marketing
          </p>

          <h1 className="mt-2 text-3xl font-semibold text-white">
            Auron App
          </h1>

          <p className="mt-2 text-sm text-ink-400">
            Entre para acessar seu painel.
          </p>
        </div>

        {forgot ? (
          sent ? (
            <div className="space-y-4">
              <p className="text-sm text-ink-300">
                Se <span className="text-white">{email}</span> tiver conta no CRM, enviamos um link para criar uma senha nova.
                Abra o e-mail <strong>neste mesmo navegador</strong> (olhe também o lixo eletrônico).
              </p>
              <p className="text-xs text-ink-500">Não chegou? Peça para o gestor gerar o link na tela Equipe do CRM.</p>
              <button
                type="button"
                onClick={() => {
                  setForgot(false)
                  setSent(false)
                }}
                className="text-sm font-medium text-auron-400 hover:text-auron-300"
              >
                Voltar para o login
              </button>
            </div>
          ) : (
            <form onSubmit={handleForgot} className="space-y-5">
              <p className="text-sm text-ink-400">Digite seu e-mail. Vamos mandar um link para você criar uma senha nova.</p>
              <div>
                <label htmlFor="forgot-email" className="mb-2 block text-sm text-ink-300">
                  E-mail
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-white outline-none"
                />
              </div>
              {error && <p className="text-sm text-red-400">{error}</p>}
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-auron-600 px-4 py-3 font-medium text-white disabled:opacity-60"
              >
                {loading ? 'Enviando...' : 'Enviar link'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setForgot(false)
                  setError('')
                }}
                className="w-full text-sm text-ink-400 hover:text-ink-200"
              >
                Voltar para o login
              </button>
            </form>
          )
        ) : (
        <form onSubmit={handleLogin} className="space-y-5">

          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm text-ink-300"
            >
              E-mail
            </label>

            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-white outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-sm text-ink-300"
            >
              Senha
            </label>

            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-white outline-none"
            />
          </div>

          {error && (
            <p className="text-sm text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-auron-600 px-4 py-3 font-medium text-white disabled:opacity-60"
          >
            {loading ? 'Entrando...' : 'Entrar'}
          </button>

          <button
            type="button"
            onClick={() => {
              setForgot(true)
              setError('')
            }}
            className="w-full text-sm text-ink-400 hover:text-ink-200"
          >
            Esqueci minha senha
          </button>

        </form>
        )}
      </div>
    </main>
  )
}