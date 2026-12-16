import { desc, eq, or } from 'drizzle-orm'
import { type NextRequest, NextResponse } from 'next/server'
import { database, prospeccaoOportunidadesTable } from '@/db'
import { verifyToken } from '@/lib/auth'
import { lerOportunidade } from '@/lib/oportunidades'

/**
 * Oportunidades de prospecção (apenas admin): empresas que anunciaram vagas para funções
 * que a Serviscon terceiriza. As aprovadas vão para a planilha por /api/prospeccao/sync.
 */

export const dynamic = 'force-dynamic'

function isAdmin(request: NextRequest) {
  const token = request.cookies.get('admin_token')?.value
  return Boolean(token && verifyToken(token))
}

export async function GET(request: NextRequest) {
  if (!isAdmin(request)) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  }

  try {
    const oportunidades = await database
      .select()
      .from(prospeccaoOportunidadesTable)
      .orderBy(desc(prospeccaoOportunidadesTable.createdAt), desc(prospeccaoOportunidadesTable.id))
      .all()
    return NextResponse.json({ oportunidades }, { status: 200 })
  } catch (error) {
    console.error('GET /api/prospeccao/oportunidades error:', error)
    return NextResponse.json({ error: 'Erro ao carregar as oportunidades' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  if (!isAdmin(request)) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  }

  try {
    const corpo = await request.json().catch(() => null)
    if (!corpo || typeof corpo !== 'object') {
      return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
    }

    const { dados, erros } = lerOportunidade(corpo)
    if (erros.length > 0) {
      return NextResponse.json({ error: erros.join('. ') }, { status: 400 })
    }

    // A mesma vaga (link) ou a mesma empresa (e-mail) já cadastrada
    const condicoes = []
    if (dados.link) condicoes.push(eq(prospeccaoOportunidadesTable.link, dados.link))
    if (dados.email) condicoes.push(eq(prospeccaoOportunidadesTable.email, dados.email))
    if (condicoes.length > 0) {
      const [existente] = await database
        .select()
        .from(prospeccaoOportunidadesTable)
        .where(or(...condicoes))
        .limit(1)
        .all()
      if (existente) {
        return NextResponse.json(
          { error: `Já cadastrada: ${existente.empresa} (${existente.cargo}), com o mesmo ${existente.link === dados.link ? 'link' : 'e-mail'}.` },
          { status: 409 }
        )
      }
    }

    const [criada] = await database.insert(prospeccaoOportunidadesTable).values(dados).returning()
    return NextResponse.json(criada, { status: 201 })
  } catch (error) {
    console.error('POST /api/prospeccao/oportunidades error:', error)
    return NextResponse.json({ error: 'Erro ao cadastrar a oportunidade' }, { status: 500 })
  }
}
