import { and, eq, isNull, notLike, or } from 'drizzle-orm'
import { type NextRequest, NextResponse } from 'next/server'
import { database, prospeccaoOportunidadesTable } from '@/db'
import { verifyToken } from '@/lib/auth'
import { buscarVagas } from '@/lib/buscar-vagas'
import { acharContatoDaEmpresa } from '@/lib/email-da-empresa'

/**
 * Botão "Buscar novas vagas" do painel (apenas admin): procura vagas abertas em São Luís no Gupy
 * e no Vagas.com.br e cadastra como "nova" as que ainda não estão no painel.
 */

export const dynamic = 'force-dynamic'
export const maxDuration = 60

function isAdmin(request: NextRequest) {
  const token = request.cookies.get('admin_token')?.value
  return Boolean(token && verifyToken(token))
}

const SEM_CONTATO = 'E-mail e WhatsApp não encontrados automaticamente.'
const ORCAMENTO_MS = 42000
const EM_PARALELO = 2

/** Procura e-mail (ou, sem ele, WhatsApp) das oportunidades novas ainda sem contato; para de iniciar buscas quando o tempo acaba. */
async function completarEmails() {
  const pendentes = await database
    .select()
    .from(prospeccaoOportunidadesTable)
    .where(
      and(
        eq(prospeccaoOportunidadesTable.status, 'nova'),
        isNull(prospeccaoOportunidadesTable.email),
        isNull(prospeccaoOportunidadesTable.whatsapp),
        or(isNull(prospeccaoOportunidadesTable.observacao), notLike(prospeccaoOportunidadesTable.observacao, `%${SEM_CONTATO}%`))
      )
    )
    .limit(40)
    .all()

  // uma busca por empresa, mesmo que ela tenha várias vagas
  const porEmpresa = new Map<string, typeof pendentes>()
  for (const o of pendentes) porEmpresa.set(o.empresa, [...(porEmpresa.get(o.empresa) ?? []), o])

  const inicio = Date.now()
  const fila = [...porEmpresa.entries()]
  let comEmail = 0
  let soWhatsapp = 0
  let semContato = 0
  let falhas = 0

  async function trabalhar() {
    for (let item = fila.shift(); item && Date.now() - inicio < ORCAMENTO_MS; item = fila.shift()) {
      const [empresa, vagas] = item
      let encontrado: Awaited<ReturnType<typeof acharContatoDaEmpresa>>
      try {
        encontrado = await acharContatoDaEmpresa(empresa)
      } catch {
        falhas++ // busca fora do ar: não marca, tenta de novo na próxima vez
        continue
      }
      const agora = new Date().toISOString().replace('T', ' ').slice(0, 19)
      for (const vaga of vagas) {
        const base = (vaga.observacao ?? '').trim()
        await database
          .update(prospeccaoOportunidadesTable)
          .set(
            encontrado
              ? {
                  email: encontrado.email,
                  emailOrigem: encontrado.email ? 'Site da empresa' : null,
                  whatsapp: encontrado.whatsapp,
                  observacao: `${base} ${encontrado.email ? `E-mail achado em ${encontrado.site}.` : `WhatsApp achado em ${encontrado.site} (número do próprio site, pode ser da matriz: confira se atende São Luís antes de enviar).`}`.trim(),
                  updatedAt: agora,
                }
              : { observacao: `${base} ${SEM_CONTATO}`.trim(), updatedAt: agora }
          )
          .where(eq(prospeccaoOportunidadesTable.id, vaga.id))
      }
      if (!encontrado) semContato++
      else if (encontrado.email) comEmail++
      else soWhatsapp++
    }
  }
  await Promise.all(Array.from({ length: EM_PARALELO }, trabalhar))
  return { empresasComEmail: comEmail, empresasSoWhatsapp: soWhatsapp, empresasSemContato: semContato, buscasComFalha: falhas, aguardando: fila.length }
}

const chaveDaVaga = (empresa: string, cargo: string) => `${empresa}|${cargo}`.toLowerCase()

export async function POST(request: NextRequest) {
  if (!isAdmin(request)) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  }

  try {
    const { vagas, erros } = await buscarVagas()

    const existentes = await database
      .select({ link: prospeccaoOportunidadesTable.link, empresa: prospeccaoOportunidadesTable.empresa, cargo: prospeccaoOportunidadesTable.cargo })
      .from(prospeccaoOportunidadesTable)
      .all()
    const links = new Set(existentes.map(o => o.link).filter(Boolean))
    const empresasECargos = new Set(existentes.map(o => chaveDaVaga(o.empresa, o.cargo)))

    const novas = vagas.filter(v => !(v.link && links.has(v.link)) && !empresasECargos.has(chaveDaVaga(v.empresa, v.cargo)))
    if (novas.length > 0) {
      await database.insert(prospeccaoOportunidadesTable).values(novas)
    }

    const emails = await completarEmails()

    return NextResponse.json({
      encontradas: vagas.length,
      novas: novas.length,
      jaCadastradas: vagas.length - novas.length,
      comEmail: novas.filter(v => v.email).length,
      ...emails,
      erros,
    })
  } catch (error) {
    console.error('POST /api/prospeccao/oportunidades/buscar error:', error)
    return NextResponse.json({ error: 'Erro ao buscar as vagas' }, { status: 500 })
  }
}
