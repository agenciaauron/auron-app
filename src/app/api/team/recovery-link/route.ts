import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { requireApiContext } from '@/lib/crm-context'

// Gestor gera um link de "criar nova senha" para alguém da equipe e manda pelo WhatsApp
// (para quando o e-mail do "Esqueci minha senha" não chega). Ninguém vê nem digita a senha de ninguém.
export async function POST(request: Request) {
  const { context, error: contextError } = await requireApiContext({ managerOnly: true })
  if (contextError) return contextError
  const { supabase, companyId } = context

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) {
    return NextResponse.json(
      { error: 'Falta configurar a chave SUPABASE_SERVICE_ROLE_KEY no Vercel para gerar o link.' },
      { status: 500 }
    )
  }

  const { userId } = (await request.json()) as { userId?: string }
  if (!userId) return NextResponse.json({ error: 'Pessoa inválida.' }, { status: 400 })

  // Só gera link para quem é da mesma empresa.
  const { data: member } = await supabase
    .from('company_members')
    .select('user_id')
    .eq('company_id', companyId)
    .eq('user_id', userId)
    .maybeSingle()
  if (!member) return NextResponse.json({ error: 'Essa pessoa não é da equipe.' }, { status: 404 })

  const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userData, error: userError } = await admin.auth.admin.getUserById(userId)
  const email = userData?.user?.email
  if (userError || !email) return NextResponse.json({ error: 'Não achei o e-mail dessa pessoa.' }, { status: 404 })

  const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email })
  const tokenHash = data?.properties?.hashed_token
  if (error || !tokenHash) {
    return NextResponse.json({ error: 'Não foi possível gerar o link agora.' }, { status: 500 })
  }

  const origin = new URL(request.url).origin
  // Abre a tela "Criar nova senha", que só usa o link quando a pessoa clica em "Continuar"
  // (a prévia de link do WhatsApp abre o endereço sozinha e queimaria um link de uso único).
  const link = `${origin}/nova-senha?token_hash=${encodeURIComponent(tokenHash)}&type=recovery`
  return NextResponse.json({ link, email })
}
