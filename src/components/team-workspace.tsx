'use client'

import { useState } from 'react'
import { ROLE_LABELS, type TeamMember } from '@/lib/crm'

type Props = {
  team: TeamMember[]
  currentUserId: string
}

type LinkState = { link?: string; error?: string; loading?: boolean; copied?: boolean }

// Equipe do CRM. Quem esqueceu a senha: o gestor gera um link e manda pelo WhatsApp;
// a pessoa abre e cria a senha nova sozinha.
export function TeamWorkspace({ team, currentUserId }: Props) {
  const [links, setLinks] = useState<Record<string, LinkState>>({})

  async function generate(userId: string) {
    setLinks((current) => ({ ...current, [userId]: { loading: true } }))
    const response = await fetch('/api/team/recovery-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    })
    const result = await response.json()
    setLinks((current) => ({
      ...current,
      [userId]: response.ok ? { link: result.link } : { error: result.error || 'Não foi possível gerar o link.' },
    }))
  }

  async function copy(userId: string, link: string) {
    try {
      await navigator.clipboard.writeText(link)
      setLinks((current) => ({ ...current, [userId]: { ...current[userId], copied: true } }))
    } catch {
      // Sem permissão para a área de transferência: a pessoa copia na mão.
    }
  }

  const sorted = [...team].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

  return (
    <>
      <header className="mb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-auron-400">Equipe</p>
        <h1 className="mt-1.5 font-display text-[28px] font-semibold tracking-tight text-ink-50">Quem usa o CRM</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-500">
          Alguém esqueceu a senha? Clique em &quot;Gerar link de nova senha&quot; e mande o link pelo WhatsApp. A pessoa abre e
          cria a senha nova sozinha. O link vale por pouco tempo e só funciona uma vez.
        </p>
      </header>

      <section className="overflow-hidden rounded-2xl border border-ink-800 bg-ink-900/45">
        <ul className="divide-y divide-ink-800/80">
          {sorted.map((member) => {
            const state = links[member.user_id] ?? {}
            const message = state.link
              ? `Oi, ${member.name.split(' ')[0]}! Para criar sua nova senha do CRM da Auron, abra este link: ${state.link}`
              : ''
            return (
              <li key={member.user_id} className="px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink-100">
                      {member.name}
                      {member.user_id === currentUserId && <span className="ml-2 text-xs text-ink-500">(você)</span>}
                    </p>
                    <p className="text-xs text-ink-500">{ROLE_LABELS[member.role as keyof typeof ROLE_LABELS] ?? member.role}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => generate(member.user_id)}
                    disabled={state.loading}
                    className="rounded-lg border border-ink-700 px-3 py-2 text-xs font-medium text-ink-200 transition hover:bg-ink-800 disabled:opacity-60"
                  >
                    {state.loading ? 'Gerando...' : 'Gerar link de nova senha'}
                  </button>
                </div>

                {state.error && <p className="mt-3 text-sm text-red-400">{state.error}</p>}

                {state.link && (
                  <div className="mt-3 space-y-2 rounded-xl border border-ink-800 bg-ink-950/60 p-3">
                    <p className="break-all font-mono text-[11px] text-ink-400">{state.link}</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => copy(member.user_id, message)}
                        className="rounded-lg bg-auron-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-auron-500"
                      >
                        {state.copied ? 'Mensagem copiada' : 'Copiar mensagem com o link'}
                      </button>
                      <a
                        href={`https://web.whatsapp.com/send?text=${encodeURIComponent(message)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-whatsapp/40 px-3 py-1.5 text-xs font-medium text-whatsapp transition hover:bg-whatsapp/10"
                      >
                        Mandar pelo WhatsApp Web
                      </a>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    </>
  )
}
