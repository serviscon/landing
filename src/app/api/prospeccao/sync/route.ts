import { type NextRequest, NextResponse } from 'next/server'
import { database, prospeccaoDescadastrosTable, prospeccaoPainelTable } from '@/db'
import { iguais, segredoProspeccao } from '@/lib/prospeccao'

/**
 * Chamado pelo Apps Script da planilha de prospecção (função sincronizar):
 * recebe a foto atual da planilha para o painel e devolve quem pediu descadastro.
 */
export async function POST(request: NextRequest) {
  const segredo = segredoProspeccao()
  const corpo = await request.json().catch(() => null)
  if (!segredo || !corpo || typeof corpo.secret !== 'string' || !iguais(corpo.secret, segredo)) {
    return NextResponse.json({ ok: false, error: 'não autorizado' }, { status: 401 })
  }

  try {
    if (corpo.painel && typeof corpo.painel === 'object') {
      const agora = new Date().toISOString().replace('T', ' ').slice(0, 19)
      await database
        .insert(prospeccaoPainelTable)
        .values({ id: 1, dados: corpo.painel, updatedAt: agora })
        .onConflictDoUpdate({ target: prospeccaoPainelTable.id, set: { dados: corpo.painel, updatedAt: agora } })
    }

    const descadastros = await database.select({ email: prospeccaoDescadastrosTable.email }).from(prospeccaoDescadastrosTable).all()
    return NextResponse.json({ ok: true, descadastros: descadastros.map(d => d.email) }, { status: 200 })
  } catch (error) {
    console.error('POST /api/prospeccao/sync error:', error)
    return NextResponse.json({ ok: false, error: 'Erro ao sincronizar' }, { status: 500 })
  }
}
