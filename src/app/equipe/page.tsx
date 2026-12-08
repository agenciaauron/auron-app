import { redirect } from 'next/navigation'
import { CrmShell } from '@/components/crm-shell'
import { TeamWorkspace } from '@/components/team-workspace'
import { getCrmContext, loadTeam } from '@/lib/crm-context'
import { isManager } from '@/lib/crm'

// Equipe: quem tem acesso ao CRM e o link de "criar nova senha" para quem esqueceu.
export default async function TeamPage() {
  const { supabase, userId, companyId, role } = await getCrmContext()
  if (!userId) redirect('/login')
  if (!companyId || !role) {
    return <main className="min-h-screen bg-ink-950 p-10 text-white">Nenhuma empresa vinculada.</main>
  }
  if (!isManager(role)) redirect('/comercial')

  const [companyResult, team] = await Promise.all([
    supabase.from('companies').select('name').eq('id', companyId).single(),
    loadTeam(supabase, companyId),
  ])

  return (
    <CrmShell companyName={companyResult.data?.name ?? 'Empresa'} role={role} activeItem="team">
      <TeamWorkspace team={team} currentUserId={userId} />
    </CrmShell>
  )
}
