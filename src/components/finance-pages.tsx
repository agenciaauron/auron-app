'use client'

// Páginas do Financeiro, uma por assunto (pedido do Rafael, 02/12/2026: "uma página para cada coisa").
// Tudo conta no mês em que o dinheiro entrou ou saiu, igual ao extrato.

import { FormEvent, useMemo, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  CHANNEL_LABELS,
  commissionOf,
  currentMonthKey,
  lifetimeByChannel,
  localMonthOf,
  money,
  monthName,
  monthsWithData,
  planGoals,
  shiftMonth,
  summarizeMonth,
  type PanelData,
  type PanelLead,
  type PanelMeeting,
} from '@/lib/finance'
import type { TeamMember } from '@/lib/crm'

function ratio(value: number, base: number) {
  return base > 0 ? value / base : null
}

function reais(value: number | null) {
  return value === null ? '—' : `R$ ${value.toFixed(2).replace('.', ',')}`
}

// ---------- peças comuns ----------

export function MonthPicker({ data, month, onChange }: { data: PanelData; month: string; onChange: (month: string) => void }) {
  const thisMonth = currentMonthKey()
  const months = useMemo(() => monthsWithData(data, thisMonth), [data, thisMonth])
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => onChange(shiftMonth(month, -1))}
        disabled={month <= months[0]}
        className="rounded-lg border border-ink-700 p-2 text-ink-400 transition hover:bg-ink-800 hover:text-ink-100 disabled:opacity-40"
        aria-label="Mês anterior"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <select
        value={month}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-sm font-medium text-ink-100 outline-none"
      >
        {[...months].reverse().map((key) => (
          <option key={key} value={key}>
            {monthName(key)}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => onChange(shiftMonth(month, 1))}
        disabled={month >= thisMonth}
        className="rounded-lg border border-ink-700 p-2 text-ink-400 transition hover:bg-ink-800 hover:text-ink-100 disabled:opacity-40"
        aria-label="Próximo mês"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
      {month === thisMonth && <span className="text-xs text-ink-500">mês em andamento</span>}
    </div>
  )
}

function BigCard({
  label,
  value,
  tone,
  children,
}: {
  label: string
  value: string
  tone?: 'good' | 'bad'
  children?: ReactNode
}) {
  return (
    <div className="rounded-2xl border border-ink-800 bg-ink-900/55 p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</p>
      <p
        className={`mt-2 font-display text-3xl font-semibold tabular ${
          tone === 'good' ? 'text-emerald-300' : tone === 'bad' ? 'text-red-300' : 'text-ink-50'
        }`}
      >
        {value}
      </p>
      {children && <div className="mt-3 space-y-1 text-sm text-ink-400">{children}</div>}
    </div>
  )
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className={muted ? 'text-ink-600' : 'text-ink-500'}>{label}</span>
      <span className="tabular text-ink-200">{value}</span>
    </div>
  )
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-xl border border-ink-800 bg-ink-900/45 p-4">
      <p className="text-[11px] uppercase tracking-wide text-ink-500">{label}</p>
      <p
        className={`mt-1 font-display text-xl font-semibold tabular ${
          tone === 'good' ? 'text-emerald-300' : tone === 'bad' ? 'text-red-300' : 'text-ink-100'
        }`}
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-xs leading-4 text-ink-500">{hint}</p>}
    </div>
  )
}

// ---------- Resumo do mês ----------

export function FinanceSummaryPage({ data, month, onMonth }: { data: PanelData; month: string; onMonth: (month: string) => void }) {
  const summary = useMemo(() => summarizeMonth(data, month), [data, month])
  const thisMonth = currentMonthKey()

  const ads = summary.channels.reduce((sum, row) => sum + row.ads, 0)
  const commission = summary.channels.reduce((sum, row) => sum + row.commission, 0)
  const marketing = summary.channels.reduce((sum, row) => sum + row.marketing, 0)
  const otherFixed = summary.fixed - summary.team
  const spent = summary.investment + summary.fixed + summary.tax
  const newCount = summary.channels.reduce((sum, row) => sum + row.newClients.length, 0)
  const newNames = summary.channels.flatMap((row) => row.newClients)
  const oldCount = summary.channels.reduce((sum, row) => sum + row.recurringClients, 0)

  return (
    <div className="space-y-6">
      <MonthPicker data={data} month={month} onChange={onMonth} />

      <div className="grid gap-4 lg:grid-cols-3">
        <BigCard label="Entrou dos clientes" value={money(summary.revenue)}>
          <Row label="Clientes novos" value={money(summary.newRevenue)} />
          <Row label="Recorrência" value={money(summary.recurringRevenue)} />
        </BigCard>

        <BigCard label="Saiu (gastos)" value={money(spent)}>
          <Row label="Anúncios (Meta)" value={money(ads)} />
          {commission > 0 && <Row label="Comissão do SDR" value={money(commission)} />}
          {summary.team > 0 && <Row label="Fixo do SDR" value={money(summary.team)} />}
          {marketing > 0 && <Row label="Marketing" value={money(marketing)} />}
          <Row label="Ferramentas, contador e outros" value={money(otherFixed)} />
          <Row label="Imposto (DAS)" value={summary.taxNoted ? money(summary.tax) : month === thisMonth ? 'ainda não anotado' : '—'} />
        </BigCard>

        <BigCard
          label={summary.profit >= 0 ? 'Lucro · mês no azul' : 'Prejuízo · mês no vermelho'}
          value={money(summary.profit)}
          tone={summary.profit >= 0 ? 'good' : 'bad'}
        >
          <Row label="Retirada dos sócios" value={money(summary.withdrawals)} />
          {summary.reserve > 0 && <Row label="Guardado na reserva" value={money(summary.reserve)} />}
          {summary.refunds > 0 && <Row label="Devolvido a cliente" value={money(summary.refunds)} />}
          <div className="border-t border-ink-800 pt-1">
            <Row label="Sobrou no caixa" value={money(summary.cash)} />
          </div>
          {month === thisMonth && (
            <p className="pt-1 text-xs text-ink-500">
              Mês em andamento: os gastos fixos já contam inteiros e as mensalidades ainda vão entrar.
            </p>
          )}
        </BigCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <BigCard label={`Clientes novos · ${newCount}`} value={money(summary.newRevenue)}>
          <p className="text-xs leading-5 text-ink-500">
            {newNames.length ? newNames.join(', ') : 'Nenhum cliente novo pagou neste mês.'}
          </p>
        </BigCard>
        <BigCard label={`Recorrência · ${oldCount} clientes`} value={money(summary.recurringRevenue)}>
          <p className="text-xs leading-5 text-ink-500">Mensalidade de quem já era cliente antes deste mês.</p>
        </BigCard>
      </div>
    </div>
  )
}

// ---------- Processos (tráfego, indicação, prospecção, orgânico) ----------

export function FinanceProcessesPage({ data, month, onMonth }: { data: PanelData; month: string; onMonth: (month: string) => void }) {
  const thisMonth = currentMonthKey()
  const months = useMemo(() => monthsWithData(data, thisMonth), [data, thisMonth])
  const summary = useMemo(() => summarizeMonth(data, month), [data, month])
  const lifetime = useMemo(() => lifetimeByChannel(data, months), [data, months])
  const traffic = summary.channels.find((row) => row.channel === 'trafego')!
  const trafficReturn = ratio(traffic.newRevenue, traffic.investment)
  const trafficLife = lifetime.find((row) => row.channel === 'trafego')
  const rows = summary.channels.filter(
    (row) => row.revenue > 0 || row.investment > 0 || lifetime.some((item) => item.channel === row.channel && item.clients > 0)
  )

  return (
    <div className="space-y-6">
      <MonthPicker data={data} month={month} onChange={onMonth} />

      <section>
        <h2 className="mb-3 font-semibold text-ink-100">Tráfego pago em {monthName(month)}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Investido" value={money(traffic.investment)} hint={`Meta ${money(traffic.ads)} + comissão ${money(traffic.commission)}`} />
          <Stat label="Clientes novos" value={String(traffic.newClients.length)} hint={traffic.newClients.join(', ') || undefined} />
          <Stat label="Custo por cliente (CAC)" value={money(traffic.cac)} />
          <Stat label="Entrou dos novos" value={money(traffic.newRevenue)} hint="1º pagamento de quem entrou no mês" />
          <Stat
            label="Cada R$ 1 voltou"
            value={reais(trafficReturn)}
            tone={trafficReturn === null ? undefined : trafficReturn >= 1 ? 'good' : 'bad'}
            hint="só no 1º mês; cresce a cada mês que o cliente fica"
          />
        </div>
        {trafficLife?.cac && trafficLife.ltv ? (
          <p className="mt-3 text-sm text-ink-400">
            Desde o começo: cada cliente do tráfego custou <strong className="text-ink-100">{money(trafficLife.cac)}</strong> e
            pagou <strong className="text-ink-100">{money(trafficLife.ltv)}</strong> enquanto ficou. Cada R$ 1 voltou{' '}
            <strong className="text-emerald-300">{reais(trafficLife.ltvToCac)}</strong>.
          </p>
        ) : null}
      </section>

      <section className="overflow-hidden rounded-2xl border border-ink-800 bg-ink-900/45">
        <h2 className="px-5 pt-5 font-semibold text-ink-100">Cada processo em {monthName(month)}</h2>
        <div className="overflow-x-auto">
          <table className="mt-3 w-full min-w-[760px] text-left text-sm">
            <thead className="border-y border-ink-800 text-xs uppercase tracking-wide text-ink-600">
              <tr>
                <th className="px-5 py-3 font-medium">Processo</th>
                <th className="px-5 py-3 text-right font-medium">Clientes novos</th>
                <th className="px-5 py-3 text-right font-medium">Entrou dos novos</th>
                <th className="px-5 py-3 text-right font-medium">Recorrência</th>
                <th className="px-5 py-3 text-right font-medium">Investido</th>
                <th className="px-5 py-3 text-right font-medium">CAC</th>
                <th className="px-5 py-3 text-right font-medium">Saíram</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800/80">
              {rows.map((row) => (
                <tr key={row.channel}>
                  <td className="px-5 py-3 font-medium text-ink-200">{CHANNEL_LABELS[row.channel]}</td>
                  <td className="px-5 py-3 text-right tabular text-ink-300">{row.newClients.length}</td>
                  <td className="px-5 py-3 text-right tabular text-ink-300">{money(row.newRevenue)}</td>
                  <td className="px-5 py-3 text-right tabular text-ink-300">{money(row.recurringRevenue)}</td>
                  <td className="px-5 py-3 text-right tabular text-ink-300">{money(row.investment)}</td>
                  <td className="px-5 py-3 text-right tabular text-ink-300">{row.newClients.length ? money(row.cac) : '—'}</td>
                  <td className={`px-5 py-3 text-right tabular ${row.churned.length ? 'text-red-300' : 'text-ink-300'}`}>
                    {row.churned.length}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-ink-800 bg-ink-900/45">
        <div className="px-5 pt-5">
          <h2 className="font-semibold text-ink-100">Cada processo desde o começo</h2>
          <p className="mt-1 text-xs text-ink-500">Desde {monthName(months[0])}, contando também quem já saiu.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="mt-3 w-full min-w-[760px] text-left text-sm">
            <thead className="border-y border-ink-800 text-xs uppercase tracking-wide text-ink-600">
              <tr>
                <th className="px-5 py-3 font-medium">Processo</th>
                <th className="px-5 py-3 text-right font-medium">Clientes</th>
                <th className="px-5 py-3 text-right font-medium">Ativos hoje</th>
                <th className="px-5 py-3 text-right font-medium">Entrou ao todo</th>
                <th className="px-5 py-3 text-right font-medium">Investido</th>
                <th className="px-5 py-3 text-right font-medium">CAC</th>
                <th className="px-5 py-3 text-right font-medium">Cada cliente pagou</th>
                <th className="px-5 py-3 text-right font-medium">Fica (meses)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800/80">
              {lifetime.map((row) => (
                <tr key={row.channel}>
                  <td className="px-5 py-3 font-medium text-ink-200">{CHANNEL_LABELS[row.channel]}</td>
                  <td className="px-5 py-3 text-right tabular text-ink-300">{row.clients}</td>
                  <td className="px-5 py-3 text-right tabular text-ink-300">{row.active}</td>
                  <td className="px-5 py-3 text-right tabular text-ink-300">{money(row.revenue)}</td>
                  <td className="px-5 py-3 text-right tabular text-ink-300">{money(row.investment)}</td>
                  <td className="px-5 py-3 text-right tabular text-ink-300">
                    {row.clients === 0 ? '—' : row.cac ? money(row.cac) : 'R$ 0'}
                  </td>
                  <td className="px-5 py-3 text-right tabular text-ink-300">{money(row.ltv)}</td>
                  <td className="px-5 py-3 text-right tabular text-ink-300">{row.avgMonths?.toFixed(1).replace('.', ',') ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

// ---------- SDR ----------

export function FinanceSdrPage({
  data,
  month,
  onMonth,
  leads,
  meetings,
  team,
}: {
  data: PanelData
  month: string
  onMonth: (month: string) => void
  leads: PanelLead[]
  meetings: PanelMeeting[]
  team: TeamMember[]
}) {
  const summary = useMemo(() => summarizeMonth(data, month), [data, month])
  const rows = team
    .filter((member) => member.role === 'sdr')
    .map((member) => {
      const ownLeads = leads.filter((lead) => lead.sdr_id === member.user_id && localMonthOf(lead.created_at) === month)
      const ownMeetings = meetings.filter((item) => item.user_id === member.user_id && localMonthOf(item.created_at) === month)
      const ownSales = data.sales.filter((sale) => sale.sdr_id === member.user_id && sale.won_at && localMonthOf(sale.won_at) === month)
      return {
        member,
        leads: ownLeads.length,
        meetings: ownMeetings.length,
        sales: ownSales,
        sold: ownSales.reduce((sum, sale) => sum + Number(sale.sale_value ?? 0), 0),
        commission: ownSales.reduce((sum, sale) => sum + commissionOf(sale), 0),
      }
    })
    // Só quem teve movimento no mês (a conta de teste fica de fora).
    .filter((row) => row.leads + row.meetings + row.sales.length > 0)

  return (
    <div className="space-y-6">
      <MonthPicker data={data} month={month} onChange={onMonth} />

      {rows.length === 0 && (
        <p className="rounded-xl border border-dashed border-ink-800 px-4 py-10 text-center text-sm text-ink-600">
          Nenhum movimento de SDR em {monthName(month)}.
        </p>
      )}

      {rows.map((row) => {
        const cost = summary.team + row.commission
        return (
          <section key={row.member.user_id} className="space-y-3">
            <h2 className="font-semibold text-ink-100">{row.member.name}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Leads com ele" value={String(row.leads)} hint="leads que entraram no mês com ele" />
              <Stat label="Reuniões marcadas" value={String(row.meetings)} />
              <Stat label="Vendas" value={String(row.sales.length)} hint={row.sales.map((sale) => sale.name).join(', ') || undefined} />
              <Stat
                label="Conversão"
                value={row.leads ? `${((row.sales.length / row.leads) * 100).toFixed(1).replace('.', ',')}%` : '—'}
                hint="vendas ÷ leads do mês"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Comissão" value={money(row.commission, 2)} hint={`sobre ${money(row.sold)} em 1ª mensalidade`} />
              <Stat label="Fixo pago no mês" value={money(summary.team, 2)} hint="todo dia 5" />
              <Stat label="Custo total" value={money(cost, 2)} />
              <Stat label="Custo por venda" value={row.sales.length ? money(cost / row.sales.length) : '—'} />
            </div>
          </section>
        )
      })}

      <p className="text-xs text-ink-500">
        Comissão: 10% da 1ª mensalidade em cliente que ele prospectou e 5% em cliente do tráfego, calculada pelas vendas do CRM (não precisa anotar).
      </p>
    </div>
  )
}

// ---------- Metas ----------

export function FinanceGoalsPage({ data, profitGoal }: { data: PanelData; profitGoal: number | null }) {
  const router = useRouter()
  const [draft, setDraft] = useState(profitGoal ? String(profitGoal) : '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const plan = useMemo(() => planGoals(data, profitGoal), [data, profitGoal])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    const response = await fetch('/api/finance/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profitGoal: draft }),
    })
    const result = await response.json()
    setSaving(false)
    if (!response.ok) {
      setError(result.error || 'Não foi possível salvar a meta.')
      return
    }
    router.refresh()
  }

  return (
    <div className="space-y-6">
      <form onSubmit={save} className="flex flex-wrap items-end gap-3 rounded-2xl border border-ink-800 bg-ink-900/45 p-5">
        <label className="text-sm text-ink-300">
          <span className="mb-1.5 block">Quanto vocês querem de lucro por mês?</span>
          <input
            type="number"
            min="0"
            step="100"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="R$ 0"
            className="w-48 rounded-lg border border-ink-700 bg-ink-950 px-3 py-2.5 text-ink-100 outline-none focus:border-auron-500"
          />
        </label>
        <button
          disabled={saving}
          className="rounded-lg bg-auron-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-auron-500 disabled:opacity-60"
        >
          {saving ? 'Salvando...' : 'Salvar meta'}
        </button>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </form>

      <section className="space-y-3">
        <h2 className="font-semibold text-ink-100">Hoje</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Clientes ativos" value={String(plan.activeClients)} hint={`${money(plan.recurringRevenue)} por mês`} />
          <Stat label="Mensalidade média" value={money(plan.ticket)} />
          <Stat
            label="Custos por mês"
            value={money(plan.avgFixed + plan.avgInvestment)}
            hint="média dos últimos 3 meses, já com o fixo do SDR"
          />
          <Stat
            label="Para pagar os custos"
            value={plan.breakEvenClients === null ? '—' : `${plan.breakEvenClients} clientes`}
            tone={plan.breakEvenClients !== null && plan.activeClients >= plan.breakEvenClients ? 'good' : 'bad'}
          />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold text-ink-100">Para chegar na meta</h2>
        {profitGoal ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label={`Para lucrar ${money(profitGoal)}`} value={plan.goalClients === null ? '—' : `${plan.goalClients} clientes ativos`} />
            <Stat label="Faltam" value={plan.missingClients === null ? '—' : `${plan.missingClients} clientes`} tone={plan.missingClients === 0 ? 'good' : undefined} />
            <Stat
              label="Fechar por mês"
              value={plan.newPerMonth === null ? '—' : `${plan.newPerMonth} clientes`}
              hint={`repõe ~${plan.avgChurn.toFixed(1).replace('.', ',')} que saem por mês e chega na meta em 3 meses`}
            />
            <Stat label="Investir no tráfego" value={money(plan.trafficBudget)} hint={`por mês, com CAC de ${money(plan.trafficCac)}`} />
          </div>
        ) : (
          <p className="text-sm text-ink-500">Coloque acima o lucro que vocês querem por mês.</p>
        )}
      </section>
    </div>
  )
}

// ---------- Histórico ----------

export function FinanceHistoryPage({ data, onOpenMonth }: { data: PanelData; onOpenMonth: (month: string) => void }) {
  const thisMonth = currentMonthKey()
  const months = useMemo(() => monthsWithData(data, thisMonth), [data, thisMonth])
  const history = useMemo(() => months.map((key) => summarizeMonth(data, key)).reverse(), [data, months])

  return (
    <section className="overflow-hidden rounded-2xl border border-ink-800 bg-ink-900/45">
      <div className="px-5 pt-5">
        <h2 className="font-semibold text-ink-100">Mês a mês</h2>
        <p className="mt-1 text-xs text-ink-500">Clique num mês para ver o resumo dele.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="mt-3 w-full min-w-[980px] text-left text-sm">
          <thead className="border-y border-ink-800 text-xs uppercase tracking-wide text-ink-600">
            <tr>
              <th className="px-5 py-3 font-medium">Mês</th>
              <th className="px-5 py-3 text-right font-medium">Novos</th>
              <th className="px-5 py-3 text-right font-medium">Recorrência</th>
              <th className="px-5 py-3 text-right font-medium">Entrou</th>
              <th className="px-5 py-3 text-right font-medium">Saiu</th>
              <th className="px-5 py-3 text-right font-medium">Lucro</th>
              <th className="px-5 py-3 text-right font-medium">Retirada</th>
              <th className="px-5 py-3 text-right font-medium">Sobrou</th>
              <th className="px-5 py-3 text-right font-medium">Clientes novos</th>
              <th className="px-5 py-3 text-right font-medium">Saíram</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-800/80">
            {history.map((item) => (
              <tr key={item.month} onClick={() => onOpenMonth(item.month)} className="cursor-pointer transition hover:bg-ink-900/80">
                <td className="px-5 py-3 font-medium text-ink-200">{monthName(item.month)}</td>
                <td className="px-5 py-3 text-right tabular text-ink-300">{money(item.newRevenue)}</td>
                <td className="px-5 py-3 text-right tabular text-ink-300">{money(item.recurringRevenue)}</td>
                <td className="px-5 py-3 text-right tabular text-ink-200">{money(item.revenue)}</td>
                <td className="px-5 py-3 text-right tabular text-ink-300">{money(item.investment + item.fixed + item.tax)}</td>
                <td className={`px-5 py-3 text-right font-semibold tabular ${item.profit >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                  {money(item.profit)}
                </td>
                <td className="px-5 py-3 text-right tabular text-ink-300">{money(item.withdrawals)}</td>
                <td className={`px-5 py-3 text-right tabular ${item.cash >= 0 ? 'text-ink-300' : 'text-red-300'}`}>{money(item.cash)}</td>
                <td className="px-5 py-3 text-right tabular text-ink-300">{item.channels.reduce((n, row) => n + row.newClients.length, 0)}</td>
                <td className="px-5 py-3 text-right tabular text-ink-300">{item.channels.reduce((n, row) => n + row.churned.length, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
