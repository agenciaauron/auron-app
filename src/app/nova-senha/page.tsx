'use client'

import { FormEvent, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

// Criar nova senha: a pessoa chega aqui pelo link de recuperação (já entrou com ele).
export default function NewPasswordPage() {
  const router = useRouter()
  const [checking, setChecking] = useState(true)
  const [email, setEmail] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)
  // Link gerado pelo gestor: só é usado quando a pessoa clica em "Continuar".
  const [tokenHash, setTokenHash] = useState<string | null>(null)
  const [verifying, setVerifying] = useState(false)

  useEffect(() => {
    const hash = new URLSearchParams(window.location.search).get('token_hash')
    if (hash) {
      queueMicrotask(() => {
        setTokenHash(hash)
        setChecking(false)
      })
      return
    }
    createClient()
      .auth.getUser()
      .then(({ data }) => {
        setEmail(data.user?.email ?? null)
        setChecking(false)
      })
  }, [])

  async function continueWithLink() {
    if (!tokenHash) return
    setVerifying(true)
    setError('')
    const supabase = createClient()
    const { error: verifyError } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash })
    setVerifying(false)
    setTokenHash(null)
    window.history.replaceState(null, '', '/nova-senha')
    if (verifyError) {
      setEmail(null)
      return
    }
    const { data } = await supabase.auth.getUser()
    setEmail(data.user?.email ?? null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (password.length < 8) {
      setError('A senha precisa ter pelo menos 8 caracteres.')
      return
    }
    if (password !== confirm) {
      setError('As duas senhas não são iguais.')
      return
    }

    setSaving(true)
    const { error: updateError } = await createClient().auth.updateUser({ password })
    setSaving(false)

    if (updateError) {
      setError(
        updateError.message.toLowerCase().includes('different')
          ? 'Escolha uma senha diferente da anterior.'
          : 'Não foi possível salvar a senha. Peça um novo link e tente de novo.'
      )
      return
    }

    setDone(true)
    setTimeout(() => {
      router.push('/dashboard')
      router.refresh()
    }, 1500)
  }

  const inputClass = 'w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-white outline-none focus:border-auron-500'

  return (
    <main className="flex min-h-screen items-center justify-center bg-ink-950 px-6">
      <div className="w-full max-w-md rounded-2xl border border-ink-800 bg-ink-900 p-8">
        <p className="text-sm font-medium text-auron-400">Auron Marketing</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Criar nova senha</h1>

        {checking ? (
          <p className="mt-6 text-sm text-ink-400">Carregando...</p>
        ) : tokenHash ? (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-ink-300">Clique em continuar para criar a sua senha nova do CRM.</p>
            <button
              type="button"
              onClick={continueWithLink}
              disabled={verifying}
              className="w-full rounded-lg bg-auron-600 px-4 py-3 font-medium text-white disabled:opacity-60"
            >
              {verifying ? 'Abrindo...' : 'Continuar'}
            </button>
          </div>
        ) : !email ? (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-ink-300">
              Esse link expirou ou já foi usado. Peça um novo para o gestor (tela Equipe) ou use &quot;Esqueci minha senha&quot; no login.
            </p>
            <Link href="/login" className="inline-block text-sm font-medium text-auron-400 hover:text-auron-300">
              Ir para o login
            </Link>
          </div>
        ) : done ? (
          <p className="mt-6 text-sm text-emerald-300">Senha salva! Entrando no CRM...</p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <p className="text-sm text-ink-400">
              Conta: <span className="text-ink-200">{email}</span>
            </p>
            <div>
              <label htmlFor="password" className="mb-2 block text-sm text-ink-300">
                Nova senha
              </label>
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={inputClass}
              />
              <p className="mt-1.5 text-xs text-ink-500">Pelo menos 8 caracteres.</p>
            </div>
            <div>
              <label htmlFor="confirm" className="mb-2 block text-sm text-ink-300">
                Repita a nova senha
              </label>
              <input
                id="confirm"
                type="password"
                autoComplete="new-password"
                required
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                className={inputClass}
              />
            </div>
            {error && <p className="text-sm text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-auron-600 px-4 py-3 font-medium text-white disabled:opacity-60"
            >
              {saving ? 'Salvando...' : 'Salvar nova senha'}
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
