import { type NextRequest, NextResponse } from 'next/server'
import { database, prospeccaoOportunidadesTable } from '@/db'
import { verifyToken } from '@/lib/auth'
import { buscarVagas } from '@/lib/buscar-vagas'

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

    return NextResponse.json({
      encontradas: vagas.length,
      novas: novas.length,
      jaCadastradas: vagas.length - novas.length,
      comEmail: novas.filter(v => v.email).length,
      erros,
    })
  } catch (error) {
    console.error('POST /api/prospeccao/oportunidades/buscar error:', error)
    return NextResponse.json({ error: 'Erro ao buscar as vagas' }, { status: 500 })
  }
}
