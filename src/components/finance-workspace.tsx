'use client'

import { FormEvent, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FinanceExpenses } from '@/components/finance-expenses'
import {
  FinanceGoalsPage,
  FinanceHistoryPage,
  FinanceProcessesPage,
  FinanceSdrPage,
  FinanceSummaryPage,
} from '@/components/finance-pages'
import {
  CHANNEL_LABELS,
  FINANCE_CHANNELS,
  type FinanceChannel,
  type PanelExpense,
  type PanelMeeting,
  type PanelRecurring,
} from '@/lib/finance'
import type { TeamMember } from '@/lib/crm'

type FinanceClient = {
  id: string
  name: string
  monthly_amount: number | string
  due_day: number
  billing_cycle: 'monthly' | 'biweekly'
  second_due_day: number | null
  billing_start: string | null
  status: 'active' | 'paused' | 'cancelled'
  notes: string | null
  channel: FinanceChannel | null
  ended_at: string | null
  created_at: string
  updated_at: string
}

type FinancePayment = {
  id: string
  finance_client_id: string
  competence: string
  installment: number | null
  due_date: string
  paid_at: string
  amount: number | string
  due_amount?: number | string | null
  payment_method: string | null
  notes: string | null
  created_at: string
}

type FinanceLead = {
  id: string
  name: string
  origin: string | null
  sdr_id: string | null
  sale_value: number | string | null
  won_at: string | null
  created_at: string
}

type Props = {
  clients: FinanceClient[]
  payments: FinancePayment[]
  financeReady: boolean
  expenses: PanelExpense[]
  recurring: PanelRecurring[]
  profitGoal: number | null
  leads: FinanceLead[]
  meetings: PanelMeeting[]
  team: TeamMember[]
}

type Tab = 'resumo' | 'cobrancas' | 'clients' | 'expenses' | 'processos' | 'sdr' | 'metas' | 'historico'

function money(value: number | string) {
  return Number(value).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
}

function isoToday() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function currentCompetence() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function competenceDate(value: string) {
  return value.slice(0, 7)
}

function dueDateForCurrentMonth(dueDay: number) {
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth()
  const lastDay = new Date(year, month + 1, 0).getDate()
  return new Date(year, month, Math.min(dueDay, lastDay))
}

// Diferença em dias de calendário (ignora horário e horário de verão).
// Antes o vencimento era 23:59 e "hoje" 00:00, o que deixava tudo 1 dia adiantado.
function daysBetween(a: Date, b: Date) {
  const dayMs = 1000 * 60 * 60 * 24
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.round((utcA - utcB) / dayMs)
}

type Installment = {
  number: 1 | 2
  dueDay: number
  dueDate: Date
  amount: number
}

function isBiweekly(client: FinanceClient) {
  return client.billing_cycle === 'biweekly' && Boolean(client.second_due_day)
}

function parseLocalDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return new Date(year, month - 1, day)
}

// Nada antes do início da cobrança é cobrado (ex.: cliente que começou dia 19
// não deve aparecer atrasado por um vencimento dia 03 do mesmo mês).
function billingStartOf(client: FinanceClient) {
  return parseLocalDate(client.billing_start ?? client.created_at)
}

// Mensal: uma cobrança no mês. Quinzenal: duas, cada uma com o valor cadastrado.
function installmentsFor(client: FinanceClient, includeBeforeStart = false): Installment[] {
  const amount = Number(client.monthly_amount)
  const start = billingStartOf(client)
  const days = isBiweekly(client)
    ? [client.due_day, client.second_due_day as number]
    : [client.due_day]
  return days
    .map((dueDay, index) => ({
      number: (index + 1) as 1 | 2,
      dueDay,
      dueDate: dueDateForCurrentMonth(dueDay),
      amount,
    }))
    .filter((installment) => includeBeforeStart || installment.dueDate >= start)
}

// Próximo vencimento depois de hoje (pode cair no mês seguinte).
function nextDueAfter(client: FinanceClient, today: Date) {
  const days = isBiweekly(client)
    ? [client.due_day, client.second_due_day as number]
    : [client.due_day]
  const candidates: Date[] = []
  for (const offset of [0, 1]) {
    for (const day of days) {
      const year = today.getFullYear()
      const month = today.getMonth() + offset
      const lastDay = new Date(year, month + 1, 0).getDate()
      candidates.push(new Date(year, month, Math.min(day, lastDay)))
    }
  }
  return candidates
    .filter((date) => date > today)
    .sort((a, b) => a.getTime() - b.getTime())[0]
}

function shortDate(date: Date) {
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

function monthlyValue(client: FinanceClient) {
  return Number(client.monthly_amount) * (isBiweekly(client) ? 2 : 1)
}

function pad(day: number) {
  return String(day).padStart(2, '0')
}

function dueDaysLabel(client: FinanceClient) {
  if (!isBiweekly(client)) return `dia ${pad(client.due_day)}`
  const [first, second] = [client.due_day, client.second_due_day as number].sort((a, b) => a - b)
  return `dias ${pad(first)} e ${pad(second)}`
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function amountLabel(client: FinanceClient) {
  return isBiweekly(client)
    ? `${money(client.monthly_amount)} por quinzena`
    : money(client.monthly_amount)
}

export function FinanceWorkspace({ clients, payments, financeReady, expenses, recurring, profitGoal, leads, meetings, team }: Props) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('resumo')
  const [panelMonth, setPanelMonth] = useState(currentCompetence())
  const [clientModal, setClientModal] = useState<FinanceClient | 'new' | null>(null)
  const [paymentClient, setPaymentClient] = useState<FinanceClient | null>(null)
  const [deletingClient, setDeletingClient] = useState<FinanceClient | null>(null)
  const [modalCycle, setModalCycle] = useState<'monthly' | 'biweekly'>('monthly')
  const [modalDueDay, setModalDueDay] = useState('')
  const [modalStart, setModalStart] = useState('')
  const [payInstallment, setPayInstallment] = useState(1)
  const [payCompetence, setPayCompetence] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const competence = currentCompetence()
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const activeClients = clients.filter((client) => client.status === 'active')
  // Dados do painel de processos (inclui quem já saiu).
  const panelData = useMemo(
    () => ({
      clients,
      payments,
      expenses,
      recurring,
      sales: leads.filter((lead) => lead.won_at),
    }),
    [clients, payments, expenses, recurring, leads]
  )
  // Quem saiu (cancelado) não aparece na lista: fica guardado só para os relatórios.
  const listedClients = clients
    .filter((client) => client.status !== 'cancelled')
    .sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name, 'pt-BR') : a.status === 'active' ? -1 : 1))
  const monthPayments = payments.filter((payment) => competenceDate(payment.competence) === competence)
  const cashThisMonth = payments.filter((payment) => payment.paid_at.slice(0, 7) === competence)

  const stats = useMemo(() => {
    const recurring = activeClients.reduce((sum, client) => sum + monthlyValue(client), 0)
    const received = cashThisMonth.reduce((sum, payment) => sum + Number(payment.amount), 0)

    let receivable = 0
    let overdue = 0

    for (const client of activeClients) {
      for (const installment of installmentsFor(client)) {
        // Pagamento parcial (ex.: só a entrada) continua devendo a diferença.
        const paid = monthPayments
          .filter(
            (payment) =>
              payment.finance_client_id === client.id &&
              (payment.installment ?? 1) === installment.number
          )
          .reduce((sum, payment) => sum + Number(payment.amount), 0)
        const missing = expectedFor(client, competence, installment.number) - paid
        if (missing <= 0.009) continue

        receivable += missing
        if (installment.dueDate < today && paid === 0) {
          overdue += missing
        }
      }
    }

    // Atrasos dos meses anteriores (até 60 dias).
    for (const client of activeClients) {
      for (const item of pastOverdue(client)) {
        receivable += item.missing
        overdue += item.missing
      }
    }

    return { recurring, received, receivable, overdue }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeClients, cashThisMonth, monthPayments, today])

  // Quanto valia a parcela: o valor guardado no pagamento (preço da época) ou a mensalidade atual.
  function expectedFor(client: FinanceClient, comp: string, installment: number) {
    const stored = payments.find(
      (payment) =>
        payment.finance_client_id === client.id &&
        competenceDate(payment.competence) === comp &&
        (payment.installment ?? 1) === installment &&
        payment.due_amount != null
    )?.due_amount
    return stored != null ? Number(stored) : Number(client.monthly_amount)
  }

  // Quanto já entrou numa parcela de uma competência qualquer ("2026-11").
  function paidIn(clientId: string, comp: string, installment: number) {
    return payments
      .filter(
        (payment) =>
          payment.finance_client_id === clientId &&
          competenceDate(payment.competence) === comp &&
          (payment.installment ?? 1) === installment
      )
      .reduce((sum, payment) => sum + Number(payment.amount), 0)
  }

  // Parcelas dos 2 meses anteriores (até 60 dias) que venceram e não foram pagas (ou foram só em parte).
  function pastOverdue(client: FinanceClient) {
    const start = billingStartOf(client)
    const limit = new Date(today)
    limit.setDate(limit.getDate() - 60)
    const days = isBiweekly(client) ? [client.due_day, client.second_due_day as number] : [client.due_day]
    const late: { comp: string; number: 1 | 2; dueDate: Date; missing: number }[] = []
    for (const offset of [2, 1]) {
      const year = today.getFullYear()
      const month = today.getMonth() - offset
      const first = new Date(year, month, 1)
      const comp = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}`
      const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
      days.forEach((day, index) => {
        const dueDate = new Date(first.getFullYear(), first.getMonth(), Math.min(day, lastDay))
        if (dueDate < start || dueDate < limit) return
        const number = (index + 1) as 1 | 2
        const missing = expectedFor(client, comp, number) - paidIn(client.id, comp, number)
        if (missing > 0.009) late.push({ comp, number, dueDate, missing })
      })
    }
    return late.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())
  }

  // Quanto já entrou numa parcela do mês (pode ser parcial, ex.: só a entrada).
  function paidFor(clientId: string, installment: number) {
    return monthPayments
      .filter((payment) => payment.finance_client_id === clientId && (payment.installment ?? 1) === installment)
      .reduce((sum, payment) => sum + Number(payment.amount), 0)
  }

  function pendingInstallments(client: FinanceClient) {
    return installmentsFor(client)
      .filter((installment) => paidFor(client.id, installment.number) < expectedFor(client, competence, installment.number) - 0.009)
      .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())
  }

  function isFullyPaid(client: FinanceClient) {
    return pendingInstallments(client).length === 0
  }

  function lastPayment(clientId: string) {
    return payments.find((payment) => payment.finance_client_id === clientId)
  }

  function billingStatus(client: FinanceClient): { label: string; className: string; detail?: string } {
    if (client.status === 'paused') {
      return { label: 'Pausado', className: 'border-ink-700 bg-ink-800/70 text-ink-300' }
    }

    if (client.status === 'cancelled') {
      return { label: 'Cancelado', className: 'border-ink-800 bg-ink-900 text-ink-500' }
    }

    // Ficou devendo de meses anteriores: aparece antes de tudo.
    const late = pastOverdue(client)
    if (late.length > 0) {
      const lateDays = Math.abs(daysBetween(late[0].dueDate, today))
      const total = late.reduce((sum, item) => sum + item.missing, 0)
      return {
        label: `Atrasado ${lateDays} ${lateDays === 1 ? 'dia' : 'dias'}`,
        className: 'border-red-500/20 bg-red-500/10 text-red-300',
        detail: `${money(total)} em aberto · venceu ${shortDate(late[0].dueDate)}${late.length > 1 ? ` e mais ${late.length - 1}` : ''}`,
      }
    }

    // Começou depois dos vencimentos deste mês: ainda não há nada a cobrar.
    if (installmentsFor(client).length === 0) {
      const first = nextDueAfter(client, today)
      return {
        label: first ? `1ª cobrança ${shortDate(first)}` : 'Sem cobrança no mês',
        className: 'border-ink-700 bg-ink-800/70 text-ink-300',
      }
    }

    const pending = pendingInstallments(client)
    if (pending.length === 0) {
      const upcoming = isBiweekly(client) ? nextDueAfter(client, today) : null
      return {
        label: 'Pago',
        className: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
        detail: upcoming ? `Próxima quinzena: ${shortDate(upcoming)}` : undefined,
      }
    }

    const next = pending[0]
    const partial = paidFor(client.id, next.number)
    const expected = expectedFor(client, competence, next.number)
    if (partial > 0) {
      return {
        label: `Falta ${money(expected - partial)}`,
        className: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
        detail: `Pagou ${money(partial)} de ${money(expected)}${isBiweekly(client) ? ` · ${next.number}ª quinzena` : ''}`,
      }
    }
    const difference = daysBetween(next.dueDate, today)
    const installmentsThisMonth = installmentsFor(client).length
    const detail = isBiweekly(client)
      ? `${next.number}ª quinzena${
          installmentsThisMonth === 2 && pending.length === 1 ? ' · 1 de 2 paga' : ''
        }`
      : undefined

    if (difference < 0) {
      const lateDays = Math.abs(difference)
      return {
        label: `Atrasado ${lateDays} ${lateDays === 1 ? 'dia' : 'dias'}`,
        className: 'border-red-500/20 bg-red-500/10 text-red-300',
        detail,
      }
    }

    if (difference === 0) {
      return { label: 'Vence hoje', className: 'border-amber-500/20 bg-amber-500/10 text-amber-300', detail }
    }

    if (difference <= 3) {
      return { label: difference === 1 ? 'Vence amanhã' : `Vence em ${difference} dias`, className: 'border-amber-500/20 bg-amber-500/10 text-amber-300', detail }
    }

    return { label: 'Em dia', className: 'border-auron-500/20 bg-auron-500/10 text-auron-300', detail }
  }

  // Primeiro vencimento em aberto (atraso antigo ou parcela deste mês).
  function firstOpenDue(client: FinanceClient) {
    const dates = [...pastOverdue(client).map((item) => item.dueDate), ...pendingInstallments(client).map((item) => item.dueDate)]
    return Math.min(...dates.map((date) => date.getTime()))
  }

  const attentionClients = activeClients
    .filter((client) => !isFullyPaid(client) || pastOverdue(client).length > 0)
    .sort((a, b) => firstOpenDue(a) - firstOpenDue(b))
    .slice(0, 6)

  function openClientModal(client: FinanceClient | 'new') {
    setError('')
    setModalCycle(client === 'new' ? 'monthly' : client.billing_cycle ?? 'monthly')
    setModalDueDay(client === 'new' ? '' : String(client.due_day))
    setModalStart(
      client === 'new'
        ? isoToday()
        : (client.billing_start ?? client.created_at).slice(0, 10)
    )
    setClientModal(client)
  }

  async function saveClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!clientModal) return

    setLoading(true)
    setError('')
    const form = new FormData(event.currentTarget)
    const editing = clientModal !== 'new'

    const response = await fetch('/api/finance/clients', {
      method: editing ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: editing ? clientModal.id : undefined,
        name: form.get('name'),
        monthlyAmount: form.get('monthlyAmount'),
        dueDay: form.get('dueDay'),
        billingCycle: modalCycle,
        billingStart: modalStart,
        secondDueDay: modalCycle === 'biweekly' ? form.get('secondDueDay') : null,
        status: editing ? form.get('status') : 'active',
        notes: form.get('notes'),
        channel: form.get('channel'),
      }),
    })

    const result = await response.json()

    if (!response.ok) {
      setError(result.error || 'Não foi possível salvar o cliente.')
      setLoading(false)
      return
    }

    setLoading(false)
    setClientModal(null)
    router.refresh()
  }

  function openPaymentModal(client: FinanceClient) {
    setError('')
    // Se está devendo de mês anterior, já abre nele.
    const late = pastOverdue(client)[0]
    setPayCompetence(late ? late.comp : competence)
    setPayInstallment(late ? late.number : (pendingInstallments(client)[0]?.number ?? 1))
    setPaymentClient(client)
  }

  async function savePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!paymentClient) return

    setLoading(true)
    setError('')
    const form = new FormData(event.currentTarget)
    const alreadyPaid = paidIn(paymentClient.id, payCompetence, payInstallment)

    const response = await fetch('/api/finance/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        financeClientId: paymentClient.id,
        competence: form.get('competence'),
        paidAt: form.get('paidAt'),
        amount: form.get('amount'),
        installment: payInstallment,
        paymentMethod: form.get('paymentMethod'),
        notes: form.get('notes'),
        complement: alreadyPaid > 0 && form.get('mode') !== 'replace',
      }),
    })

    const result = await response.json()

    if (!response.ok) {
      setError(result.error || 'Não foi possível registrar o pagamento.')
      setLoading(false)
      return
    }

    setLoading(false)
    setPaymentClient(null)
    router.refresh()
  }

  async function deleteClient() {
    if (!deletingClient) return

    setLoading(true)
    setError('')

    const response = await fetch('/api/finance/clients', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: deletingClient.id }),
    })

    const result = await response.json()

    if (!response.ok) {
      setError(result.error || 'Não foi possível excluir o cliente.')
      setLoading(false)
      return
    }

    setLoading(false)
    setDeletingClient(null)
    router.refresh()
  }

  // Uma página por assunto (pedido do Rafael, 02/12/2026).
  const tabs: { key: Tab; label: string }[] = [
    { key: 'resumo', label: 'Resumo do mês' },
    { key: 'cobrancas', label: 'Cobranças' },
    { key: 'clients', label: 'Clientes' },
    { key: 'expenses', label: 'Gastos' },
    { key: 'processos', label: 'Processos' },
    { key: 'sdr', label: 'SDR' },
    { key: 'metas', label: 'Metas' },
    { key: 'historico', label: 'Histórico' },
  ]

  if (!financeReady) {
    return (
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-auron-400">Financeiro</p>
        <h1 className="mt-1.5 font-display text-[28px] font-semibold tracking-tight text-ink-50">Controle financeiro</h1>
        <div className="mt-8 rounded-2xl border border-amber-500/20 bg-amber-500/5 p-6">
          <p className="font-medium text-amber-200">Estrutura financeira ainda não configurada.</p>
          <p className="mt-2 max-w-2xl text-sm text-ink-500">
            A tela já está instalada no CRM. Falta apenas aplicar a migration das tabelas financeiras no Supabase.
          </p>
        </div>
      </div>
    )
  }

  return (
    <>
      <header className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-auron-400">Financeiro</p>
          <h1 className="mt-1.5 font-display text-[28px] font-semibold tracking-tight text-ink-50">Controle financeiro</h1>
          <p className="mt-2 text-sm text-ink-500">
            Recorrência, cobranças, pagamentos e visão financeira da operação.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openClientModal('new')}
          className="rounded-lg bg-auron-600 px-4 py-2.5 text-sm font-medium transition hover:bg-auron-500"
        >
          Novo cliente financeiro
        </button>
      </header>

      <div className="mb-6 inline-flex flex-wrap gap-1 rounded-xl border border-ink-800 bg-ink-900 p-1">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`rounded-lg px-4 py-2 text-sm transition ${
              tab === item.key
                ? 'bg-auron-600 text-white'
                : 'text-ink-400 hover:text-ink-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'cobrancas' && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['Receita recorrente', stats.recurring, 'Total mensal dos clientes ativos'],
              ['Recebido no mês', stats.received, 'Entradas registradas neste mês'],
              ['A receber', stats.receivable, 'Cobranças do mês ainda pendentes'],
              ['Em atraso', stats.overdue, 'Valor vencido e ainda não pago'],
            ].map(([label, value, description]) => (
              <div key={String(label)} className="rounded-2xl border border-ink-800 bg-ink-900/55 p-5">
                <p className="text-xs uppercase tracking-wide text-ink-600">{String(label)}</p>
                <p className="mt-2 font-display text-2xl font-semibold tabular text-ink-50">{money(Number(value))}</p>
                <p className="mt-2 text-xs text-ink-600">{String(description)}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.3fr_0.7fr]">
            <section className="rounded-2xl border border-ink-800 bg-ink-900/45">
              <div className="flex items-center justify-between border-b border-ink-800 px-5 py-4">
                <div>
                  <h2 className="font-semibold text-ink-200">Quem está devendo ou vence logo</h2>
                  <p className="mt-1 text-xs text-ink-600">Atrasados dos últimos 60 dias e o que falta pagar neste mês.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('clients')}
                  className="text-sm text-auron-400 hover:text-auron-300"
                >
                  Ver clientes
                </button>
              </div>

              <div className="divide-y divide-ink-800/80">
                {attentionClients.map((client) => {
                  const status = billingStatus(client)
                  return (
                    <div key={client.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-medium text-ink-200">{client.name}</p>
                        <p className="mt-1 text-xs text-ink-600">
                          {amountLabel(client)} · vence {dueDaysLabel(client)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {status.detail && (
                          <span className="text-[11px] text-ink-500">{status.detail}</span>
                        )}
                        <span className={`rounded-full border px-2.5 py-1 text-xs ${status.className}`}>
                          {status.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            openPaymentModal(client)
                          }}
                          className="rounded-lg border border-ink-700 px-3 py-2 text-xs text-ink-300 transition hover:bg-ink-800"
                        >
                          Registrar pagamento
                        </button>
                      </div>
                    </div>
                  )
                })}

                {attentionClients.length === 0 && (
                  <div className="px-5 py-10 text-center text-sm text-ink-600">
                    Nenhuma cobrança pendente no momento.
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-ink-800 bg-ink-900/45 p-5">
              <p className="text-xs uppercase tracking-wide text-ink-600">Carteira recorrente</p>
              <p className="mt-2 font-display text-3xl font-semibold tabular text-ink-50">{activeClients.length}</p>
              <p className="mt-1 text-sm text-ink-500">clientes ativos</p>

              <div className="mt-6 space-y-3 border-t border-ink-800 pt-5">
                <div className="flex justify-between text-sm">
                  <span className="text-ink-500">Pagos no mês</span>
                  <span className="font-medium text-emerald-300">
                    {activeClients.filter((client) => installmentsFor(client).length > 0 && isFullyPaid(client)).length}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-ink-500">Pendentes</span>
                  <span className="font-medium text-amber-300">
                    {activeClients.filter((client) => !isFullyPaid(client)).length}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-ink-500">Pausados</span>
                  <span className="font-medium text-ink-300">
                    {clients.filter((client) => client.status === 'paused').length}
                  </span>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {tab === 'clients' && (
        <section className="overflow-hidden rounded-2xl border border-ink-800 bg-ink-900/45">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="border-b border-ink-800 text-xs uppercase tracking-wide text-ink-600">
                <tr>
                  <th className="px-5 py-4 font-medium">Cliente</th>
                  <th className="px-5 py-4 font-medium">Processo</th>
                  <th className="px-5 py-4 font-medium">Mensalidade</th>
                  <th className="px-5 py-4 font-medium">Vencimento</th>
                  <th className="px-5 py-4 font-medium">Status do mês</th>
                  <th className="px-5 py-4 font-medium">Último pagamento</th>
                  <th className="px-5 py-4 font-medium">Situação</th>
                  <th className="px-5 py-4 font-medium">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/80">
                {listedClients.map((client) => {
                  const status = billingStatus(client)
                  const last = lastPayment(client.id)

                  return (
                    <tr key={client.id} className="transition hover:bg-ink-900/80">
                      <td className="px-5 py-4">
                        <p className="font-medium text-ink-200">{client.name}</p>
                        {client.notes && <p className="mt-1 max-w-[240px] truncate text-xs text-ink-600">{client.notes}</p>}
                      </td>
                      <td className="px-5 py-4 text-ink-400">
                        {client.channel ? CHANNEL_LABELS[client.channel] : <span className="text-amber-300">Definir</span>}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium tabular text-ink-300">{money(monthlyValue(client))}</p>
                        {isBiweekly(client) && (
                          <p className="mt-0.5 text-xs text-ink-500">
                            Quinzenal · 2× {money(client.monthly_amount)}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-ink-400">{capitalize(dueDaysLabel(client))}</td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs ${status.className}`}>
                          {status.label}
                        </span>
                        {status.detail && (
                          <p className="mt-1 text-[11px] text-ink-500">{status.detail}</p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-ink-500">
                        {last ? new Date(`${last.paid_at}T12:00:00`).toLocaleDateString('pt-BR') : '—'}
                      </td>
                      <td className="px-5 py-4">
                        <span className={`text-xs font-medium ${
                          client.status === 'active'
                            ? 'text-emerald-300'
                            : client.status === 'paused'
                              ? 'text-amber-300'
                              : 'text-ink-500'
                        }`}>
                          {client.status === 'active' ? 'Ativo' : client.status === 'paused' ? 'Pausado' : 'Cancelado'}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              openPaymentModal(client)
                            }}
                            className="rounded-lg bg-auron-600/15 px-3 py-2 text-xs font-medium text-auron-300 transition hover:bg-auron-600/25"
                          >
                            Registrar pagamento
                          </button>
                          <button
                            type="button"
                            onClick={() => openClientModal(client)}
                            className="rounded-lg border border-ink-700 px-3 py-2 text-xs text-ink-400 transition hover:bg-ink-800 hover:text-ink-200"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setError('')
                              setDeletingClient(client)
                            }}
                            className="rounded-lg border border-red-500/20 px-3 py-2 text-xs text-red-300 transition hover:bg-red-500/10"
                          >
                            Excluir
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}

                {listedClients.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-5 py-14 text-center text-ink-600">
                      Nenhum cliente financeiro cadastrado ainda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'resumo' && <FinanceSummaryPage data={panelData} month={panelMonth} onMonth={setPanelMonth} />}

      {tab === 'processos' && <FinanceProcessesPage data={panelData} month={panelMonth} onMonth={setPanelMonth} />}

      {tab === 'sdr' && (
        <FinanceSdrPage data={panelData} month={panelMonth} onMonth={setPanelMonth} leads={leads} meetings={meetings} team={team} />
      )}

      {tab === 'metas' && <FinanceGoalsPage data={panelData} profitGoal={profitGoal} />}

      {tab === 'historico' && (
        <FinanceHistoryPage
          data={panelData}
          onOpenMonth={(month) => {
            setPanelMonth(month)
            setTab('resumo')
          }}
        />
      )}

      {tab === 'expenses' && <FinanceExpenses expenses={expenses} recurring={recurring} />}

      {clientModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4">
          <div className="w-full max-w-lg rounded-2xl border border-ink-800 bg-ink-900 p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-sm text-auron-400">Financeiro</p>
                <h2 className="mt-1 text-xl font-semibold">
                  {clientModal === 'new' ? 'Novo cliente financeiro' : 'Editar cliente'}
                </h2>
              </div>
              <button type="button" onClick={() => setClientModal(null)} className="text-sm text-ink-500 hover:text-white">
                Fechar
              </button>
            </div>

            <form onSubmit={saveClient} className="space-y-4">
              <input
                name="name"
                required
                defaultValue={clientModal === 'new' ? '' : clientModal.name}
                placeholder="Nome do cliente"
                className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 outline-none focus:border-auron-500"
              />

              <label className="block text-xs text-ink-500">
                <span className="mb-1.5 block">De qual processo o cliente veio?</span>
                <select
                  name="channel"
                  required
                  defaultValue={clientModal === 'new' ? '' : clientModal.channel ?? ''}
                  className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-sm text-ink-200 outline-none focus:border-auron-500"
                >
                  <option value="" disabled>
                    Escolha o processo
                  </option>
                  {FINANCE_CHANNELS.map((channel) => (
                    <option key={channel} value={channel}>
                      {CHANNEL_LABELS[channel]}
                    </option>
                  ))}
                </select>
              </label>

              <div>
                <span className="mb-1.5 block text-xs text-ink-500">Cobrança</span>
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-ink-700 bg-ink-950 p-1">
                  {([
                    ['monthly', 'Mensal'],
                    ['biweekly', 'Quinzenal'],
                  ] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setModalCycle(value)}
                      aria-pressed={modalCycle === value}
                      className={`rounded-md px-3 py-2 text-sm font-medium transition ${
                        modalCycle === value
                          ? 'bg-auron-600 text-white'
                          : 'text-ink-400 hover:text-ink-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={`grid gap-4 ${modalCycle === 'biweekly' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                <label className="text-xs text-ink-500">
                  <span className="mb-1.5 block">
                    {modalCycle === 'biweekly' ? 'Valor por quinzena' : 'Valor mensal'}
                  </span>
                  <input
                    name="monthlyAmount"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    defaultValue={clientModal === 'new' ? '' : Number(clientModal.monthly_amount)}
                    placeholder="R$ 0,00"
                    className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-sm text-ink-200 outline-none focus:border-auron-500"
                  />
                </label>

                <label className="text-xs text-ink-500">
                  <span className="mb-1.5 block">
                    {modalCycle === 'biweekly' ? '1º vencimento (dia)' : 'Dia do vencimento'}
                  </span>
                  <input
                    name="dueDay"
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={modalDueDay}
                    onChange={(event) => setModalDueDay(event.target.value)}
                    className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-sm text-ink-200 outline-none focus:border-auron-500"
                  />
                </label>

                {modalCycle === 'biweekly' && (
                  <label className="text-xs text-ink-500">
                    <span className="mb-1.5 block">2º vencimento (dia)</span>
                    <input
                      key={`second-${modalDueDay}`}
                      name="secondDueDay"
                      type="number"
                      min="1"
                      max="31"
                      required
                      defaultValue={
                        clientModal !== 'new' && clientModal.second_due_day
                          ? clientModal.second_due_day
                          : Number(modalDueDay) > 0
                            ? Math.min(Number(modalDueDay) + 15, 30)
                            : ''
                      }
                      className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-sm text-ink-200 outline-none focus:border-auron-500"
                    />
                  </label>
                )}
              </div>

              <label className="block text-xs text-ink-500">
                <span className="mb-1.5 block">Início da cobrança</span>
                <input
                  type="date"
                  required
                  value={modalStart}
                  onChange={(event) => setModalStart(event.target.value)}
                  className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-sm text-ink-200 outline-none focus:border-auron-500"
                />
                <span className="mt-1.5 block text-ink-600">
                  Vencimentos antes dessa data não são cobrados.
                </span>
              </label>

              {modalCycle === 'biweekly' && (
                <p className="-mt-1 text-xs text-ink-500">
                  Cada quinzena é cobrada e acompanhada separadamente. A receita recorrente soma as duas.
                </p>
              )}

              {clientModal !== 'new' && (
                <label className="text-xs text-ink-500">
                  <span className="mb-1.5 block">Situação do cliente</span>
                  <select
                    name="status"
                    defaultValue={clientModal.status}
                    className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-sm text-ink-200 outline-none"
                  >
                    <option value="active">Ativo</option>
                    <option value="paused">Pausado</option>
                    <option value="cancelled">Saiu (cancelado)</option>
                  </select>
                  <span className="mt-1.5 block text-ink-600">
                    Quem saiu some da lista, mas continua contando nos resultados por processo.
                  </span>
                </label>
              )}

              <textarea
                name="notes"
                rows={3}
                defaultValue={clientModal === 'new' ? '' : clientModal.notes ?? ''}
                placeholder="Observações"
                className="w-full resize-none rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-sm outline-none focus:border-auron-500"
              />

              {error && <p className="text-sm text-red-400">{error}</p>}

              <button
                disabled={loading}
                className="w-full rounded-lg bg-auron-600 px-4 py-3 font-medium transition hover:bg-auron-500 disabled:opacity-60"
              >
                {loading ? 'Salvando...' : 'Salvar'}
              </button>
            </form>
          </div>
        </div>
      )}

      {paymentClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4">
          <div className="w-full max-w-lg rounded-2xl border border-ink-800 bg-ink-900 p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-sm text-emerald-400">Registrar pagamento</p>
                <h2 className="mt-1 text-xl font-semibold">{paymentClient.name}</h2>
              </div>
              <button type="button" onClick={() => setPaymentClient(null)} className="text-sm text-ink-500 hover:text-white">
                Fechar
              </button>
            </div>

            <form onSubmit={savePayment} className="space-y-4">
              {(() => {
                const paidNow = paidIn(paymentClient.id, payCompetence, payInstallment)
                const expected = expectedFor(paymentClient, payCompetence, payInstallment)
                if (!paidNow) return null
                return (
                  <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2.5 text-xs text-amber-200">
                    {paidNow >= expected - 0.009
                      ? `Essa parcela já está paga (${money(paidNow)}).`
                      : `Já pagou ${money(paidNow)} de ${money(expected)}. O valor abaixo soma ao que já foi pago (falta ${money(expected - paidNow)}).`}
                    <label className="mt-2 flex items-center gap-2 text-ink-300">
                      <input type="checkbox" name="mode" value="replace" />
                      Substituir o que foi lançado (corrigir)
                    </label>
                  </div>
                )
              })()}
              {isBiweekly(paymentClient) && (
                <label className="block text-xs text-ink-500">
                  <span className="mb-1.5 block">Quinzena</span>
                  <select
                    name="installment"
                    value={payInstallment}
                    onChange={(event) => setPayInstallment(Number(event.target.value))}
                    className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-sm text-ink-200 outline-none"
                  >
                    {installmentsFor(paymentClient, true).map((installment) => (
                      <option key={installment.number} value={installment.number}>
                        {installment.number}ª quinzena · vence dia {pad(installment.dueDay)}
                        {(() => {
                          const paidNow = paidIn(paymentClient.id, payCompetence, installment.number)
                          if (!paidNow) return ''
                          return paidNow >= expectedFor(paymentClient, payCompetence, installment.number) - 0.009
                            ? ' (já paga)'
                            : ` (pagou ${money(paidNow)})`
                        })()}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs text-ink-500">
                  <span className="mb-1.5 block">Competência</span>
                  <input
                    name="competence"
                    type="month"
                    required
                    value={payCompetence}
                    onChange={(event) => setPayCompetence(event.target.value)}
                    className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-sm text-ink-200 outline-none"
                  />
                </label>

                <label className="text-xs text-ink-500">
                  <span className="mb-1.5 block">Data do pagamento</span>
                  <input
                    name="paidAt"
                    type="date"
                    required
                    defaultValue={isoToday()}
                    className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-sm text-ink-200 outline-none"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs text-ink-500">
                  <span className="mb-1.5 block">Valor recebido</span>
                  <input
                    key={`amount-${payCompetence}-${payInstallment}`}
                    name="amount"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    defaultValue={Math.max(
                      expectedFor(paymentClient, payCompetence, payInstallment) - paidIn(paymentClient.id, payCompetence, payInstallment),
                      0
                    ) || Number(paymentClient.monthly_amount)}
                    className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-sm text-ink-200 outline-none"
                  />
                </label>

                <label className="text-xs text-ink-500">
                  <span className="mb-1.5 block">Forma de pagamento</span>
                  <select
                    name="paymentMethod"
                    defaultValue="PIX"
                    className="w-full rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-sm text-ink-200 outline-none"
                  >
                    <option>PIX</option>
                    <option>Boleto</option>
                    <option>Transferência</option>
                    <option>Cartão</option>
                    <option>Dinheiro</option>
                    <option>Outro</option>
                  </select>
                </label>
              </div>

              <textarea
                name="notes"
                rows={3}
                placeholder="Observação do pagamento"
                className="w-full resize-none rounded-lg border border-ink-700 bg-ink-950 px-4 py-3 text-sm outline-none focus:border-auron-500"
              />

              {error && <p className="text-sm text-red-400">{error}</p>}

              <button
                disabled={loading}
                className="w-full rounded-lg bg-emerald-600 px-4 py-3 font-medium transition hover:bg-emerald-500 disabled:opacity-60"
              >
                {loading ? 'Registrando...' : 'Confirmar pagamento'}
              </button>
            </form>
          </div>
        </div>
      )}

      {deletingClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4">
          <div className="w-full max-w-md rounded-2xl border border-ink-800 bg-ink-900 p-6">
            <p className="text-sm text-red-400">Excluir cliente</p>
            <h2 className="mt-1 text-xl font-semibold">{deletingClient.name}</h2>
            <p className="mt-3 text-sm leading-6 text-ink-500">
              O cliente e todo o histórico de pagamentos dele serão removidos do financeiro. Essa ação não pode ser desfeita.
              Se quiser só parar de cobrar, edite e marque como Pausado ou Cancelado.
            </p>

            {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setDeletingClient(null)}
                disabled={loading}
                className="flex-1 rounded-lg border border-ink-700 px-4 py-3 text-sm text-ink-300 transition hover:bg-ink-800 disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={deleteClient}
                disabled={loading}
                className="flex-1 rounded-lg bg-red-600 px-4 py-3 text-sm font-medium transition hover:bg-red-500 disabled:opacity-60"
              >
                {loading ? 'Excluindo...' : 'Excluir definitivamente'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
